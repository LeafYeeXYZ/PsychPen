import { tx } from '../locale.ts'
import { gramKernel, matrixKernel } from './kernels.ts'
import { centeredProduct, columnStats, MIN_NORMAL, scaleForCorrelation } from './moments.ts'
import { wasm } from './wasm.ts'

/**
 * Model matrices store rows, while observation arrays store columns.
 *
 * 模型矩阵按行存储，观测数据按列存储。
 *
 * @inline
 */
export type Matrix = number[][]
type Vector = ArrayLike<number>

export function dot(x: Vector, y: Vector) {
  let s = 0
  for (let i = 0; i < x.length; i++) s += x[i] * y[i]
  return s
}
export function zeros(rows: number, cols = rows): Matrix {
  const result: Matrix = []
  for (let i = 0; i < rows; i++) result.push(Array<number>(cols).fill(0))
  return result
}
export function matrix(rows: number, cols: number, at: (i: number, j: number) => number) {
  const a = zeros(rows, cols)
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) a[i][j] = at(i, j)
  return a
}
export function symmetric(n: number, at: (i: number, j: number) => number) {
  const a = zeros(n)
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) a[i][j] = a[j][i] = at(i, j)
  return a
}
export function identity(n: number) {
  const a = zeros(n)
  for (let i = 0; i < n; i++) a[i][i] = 1
  return a
}
export function transpose(a: Matrix) {
  return matrix(a[0].length, a.length, (i, j) => a[j][i])
}

// Bound temporary copies per Worker, including the packed output.
const maxDoubles = 4_194_304

function acceleratedProduct(a: Matrix, b: Matrix, c: Matrix) {
  const m = a.length,
    k = b.length,
    n = b[0].length
  const size = m * k + k * n + m * n
  if (size > maxDoubles || Math.min(m, k, n) < 24) return false
  // Sparse model derivatives often skip nearly every row of the right operand.
  // Sample the left operand before paying to copy both matrices.
  let active = 0
  for (let i = 0; i < 8; i++) {
    const row = a[Math.floor(((i + 0.5) * m) / 8)]
    for (let j = 0; j < k; j++) if (row[j] !== 0) active++
  }
  if ((active * m * n) / 8 < 4 * size + 100_000) return false
  const w = wasm(matrixKernel, size * 8, 'product')
  if (!w) return false
  const data = new Float64Array(w.memory.buffer, w.base, size)
  const out = m * k + k * n
  for (let i = 0; i < m; i++) data.set(a[i], i * k)
  for (let i = 0; i < k; i++) data.set(b[i], m * k + i * n)
  w.product(w.base, w.base + 8 * m * k, w.base + 8 * out, m, k, n)
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) c[i][j] = data[out + i * n + j]
  return true
}

export function multiply(a: Matrix, b: Matrix) {
  const cols = b[0].length,
    c = zeros(a.length, cols)
  if (a.length * b.length * cols >= 500_000 && acceleratedProduct(a, b, c)) return c
  for (let i = 0; i < a.length; i++) {
    const row = c[i]
    for (let k = 0; k < b.length; k++) {
      const v = a[i][k],
        source = b[k]
      if (v !== 0) for (let j = 0; j < cols; j++) row[j] += v * source[j]
    }
  }
  return c
}
export function gram(a: Matrix) {
  return symmetric(a.length, (i, j) => dot(a[i], a[j]))
}
export function quad(x: Vector, a: Matrix) {
  let q = 0
  for (let i = 0; i < a.length; i++) q += x[i] * dot(a[i], x)
  return q
}

/**
 * Return the lower Cholesky factor and log determinant, or `undefined` if a pivot fails the tolerance check.
 *
 * 返回 Cholesky 分解的下三角因子和对数行列式。主元未通过容差检验时返回 `undefined`。
 */
export function cholesky(a: Matrix, tolerance = 1e-14) {
  const n = a.length,
    l = zeros(n)
  let logdet = 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let v = a[i][j]
      for (let k = 0; k < j; k++) v -= l[i][k] * l[j][k]
      if (i === j) {
        if (!(v > tolerance * a[i][i]) || !Number.isFinite(v)) return
        l[i][i] = Math.sqrt(v)
        logdet += Math.log(v)
      } else l[i][j] = v / l[j][j]
    }
  }
  return { lower: l, logdet }
}

/**
 * Return the inverse, log determinant and lower factor, or `undefined` if Cholesky factorization fails.
 *
 * 返回逆矩阵、对数行列式和下三角因子。Cholesky 分解失败时返回 `undefined`。
 */
export function positive(a: Matrix, tolerance = 1e-14) {
  const factor = cholesky(a, tolerance)
  if (!factor) return
  const { lower: l, logdet } = factor
  const n = a.length
  const rows = zeros(n)
  for (let j = 0; j < n; j++) {
    rows[j][j] = 1 / l[j][j]
    for (let i = j + 1; i < n; i++) {
      let v = 0
      for (let k = j; k < i; k++) v -= l[i][k] * rows[j][k]
      rows[j][i] = v / l[i][i]
    }
  }
  return { inverse: gram(rows), logdet, lower: l }
}
export function spd(
  a: Matrix,
  error = tx(
    '矩阵非正定，请检查共线、重复变量或异常解',
    'Matrix is not positive definite. Check for collinearity, duplicates or an improper solution',
  ),
) {
  const result = positive(a)
  if (!result) throw new Error(error)
  return result
}

/**
 * Invert a square matrix by partial pivoting. The matrix need not be positive definite.
 *
 * 用列主元消元法求方阵的逆，无需矩阵正定。
 */
export function inverse(x: Matrix) {
  const n = x.length,
    a = x.map((r) => r.slice()),
    b = identity(n)
  for (let i = 0; i < n; i++) {
    let p = i
    for (let j = i + 1; j < n; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j
    if (!(Math.abs(a[p][i]) > 1e-14))
      throw new Error(
        tx(
          '矩阵奇异，请检查模型识别或减少因子数',
          'Singular matrix. Check identification or extract fewer factors',
        ),
      )
    ;[a[i], a[p]] = [a[p], a[i]]
    ;[b[i], b[p]] = [b[p], b[i]]
    const d = a[i][i]
    for (let k = 0; k < n; k++) {
      a[i][k] /= d
      b[i][k] /= d
    }
    for (let j = 0; j < n; j++)
      if (i !== j) {
        const v = a[j][i]
        if (v === 0) continue
        for (let k = 0; k < n; k++) {
          a[j][k] -= v * a[i][k]
          b[j][k] -= v * b[i][k]
        }
      }
  }
  return b
}

/**
 * Return a symmetric matrix’s eigenvalues in descending order and eigenvectors in matching columns.
 *
 * 按降序返回对称矩阵的特征值，特征向量按对应顺序逐列排列。
 */
export function eigen(x: Matrix) {
  return eigenInPlace(x.map((r) => r.slice()))
}

function jacobi(a: Matrix, tolerance: number) {
  const n = a.length
  if (n * n * 2 > maxDoubles) return
  const w = wasm(matrixKernel, n * n * 16, 'jacobi')
  if (!w) return
  const data = new Float64Array(w.memory.buffer, w.base, n * n * 2)
  for (let i = 0; i < n; i++) data.set(a[i], i * n)
  if (!w.jacobi(w.base, w.base + n * n * 8, n, tolerance)) return
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) a[i][j] = a[j][i] = data[i * n + j]
  const order = a.map((_, i) => i).toSorted((i, j) => a[j][j] - a[i][i])
  return {
    values: order.map((i) => a[i][i]),
    vectors: matrix(n, n, (i, j) => data[(n + order[j]) * n + i]),
  }
}

/**
 * Diagonalize a symmetric matrix in place.
 *
 * 原地对角化对称矩阵。
 */
export function eigenInPlace(a: Matrix) {
  const n = a.length
  let max = 0
  for (const row of a) for (const v of row) max = Math.max(max, Math.abs(v))
  const tol = Number.EPSILON * max
  if (n >= 20) {
    const result = jacobi(a, tol)
    if (result) return result
  }
  const vectors = identity(n)
  for (let sweep = 0; sweep < 60; sweep++) {
    let changed = false
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const cross = a[i][j]
        if (Math.abs(cross) <= tol) continue
        changed = true
        const half = (a[j][j] - a[i][i]) / (2 * cross)
        const t = (half < 0 ? -1 : 1) / (Math.abs(half) + Math.sqrt(1 + half * half))
        const c = 1 / Math.sqrt(1 + t * t),
          s = c * t
        a[i][i] -= t * cross
        a[j][j] += t * cross
        a[i][j] = a[j][i] = 0
        for (let k = 0; k < n; k++) {
          const row = vectors[k],
            u = row[i],
            v = row[j]
          row[i] = c * u - s * v
          row[j] = s * u + c * v
          if (k === i || k === j) continue
          const y = a[k][i],
            z = a[k][j]
          a[i][k] = a[k][i] = c * y - s * z
          a[j][k] = a[k][j] = s * y + c * z
        }
      }
    if (!changed) {
      const order = a.map((_, i) => i).toSorted((i, j) => a[j][j] - a[i][i])
      return {
        values: order.map((i) => a[i][i]),
        vectors: vectors.map((row) => order.map((i) => row[i])),
      }
    }
  }
  throw new Error(
    tx(
      '对称矩阵分解未收敛，请检查输入的数值范围',
      'Symmetric decomposition failed to converge. Check the range of input values',
    ),
  )
}

/**
 * Compute cross-products in the same order as `centeredProduct` when acceleration is available.
 * Optional offsets center each column relative to its first value. Entry `i >= j` is at `i * (i + 1) / 2 + j`.
 *
 * 支持加速时，按 `centeredProduct` 的顺序累加交叉乘积。提供偏移量时，以各列首值为原点做中心化。
 * 下三角元素 `i >= j` 的位置为 `i * (i + 1) / 2 + j`。
 */
export function acceleratedGram(columns: Vector[], offsets?: number[]) {
  const p = columns.length,
    n = columns[0]?.length ?? 0
  if (p < 10 || n * p * p < 500_000) return
  const pair = n * p + ((n * p) % 2)
  const out = pair + n * 2,
    length = (p * (p + 1)) / 2
  if (out + length > maxDoubles) return
  const w = wasm(gramKernel, (out + length) * 8, 'gram')
  if (!w) return
  const values = new Float64Array(w.memory.buffer, w.base, p * n)
  for (let j = 0; j < p; j++) {
    const col = columns[j]
    if (col.length !== n) return
    if (!offsets) values.set(col, j * n)
    else {
      const origin = col[0],
        offset = offsets[j]
      for (let i = 0; i < n; i++) values[j * n + i] = col[i] - origin - offset
    }
  }
  w.gram(w.base, w.base + pair * 8, w.base + out * 8, n, n, p)
  return new Float64Array(w.memory.buffer, w.base + out * 8, length)
}

export function correlation(columns: Vector[]) {
  const stats = columns.map((values) => {
    const { squares, offset } = columnStats(values)
    if (squares >= MIN_NORMAL && Number.isFinite(squares)) return { values, squares, offset }
    const scaled = scaleForCorrelation(values)
    if (!scaled)
      throw new Error(tx('题目没有变异或取值异常', 'Check for constant items or invalid values'))
    return { values: scaled, ...columnStats(scaled) }
  })
  const products =
    columns.length < 10
      ? undefined
      : acceleratedGram(
          stats.map((s) => s.values),
          stats.map((s) => s.offset),
        )
  return symmetric(columns.length, (i, j) => {
    if (i === j) return 1
    const a = stats[i],
      b = stats[j],
      x = a.values,
      y = b.values
    const cross = products
      ? products[(i * (i + 1)) / 2 + j]
      : centeredProduct(x, y, x[0], y[0], a.offset, b.offset)
    const product = a.squares * b.squares
    return product >= MIN_NORMAL && Number.isFinite(product)
      ? cross / Math.sqrt(product)
      : cross / Math.sqrt(a.squares) / Math.sqrt(b.squares)
  })
}
