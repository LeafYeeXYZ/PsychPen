import { tx } from '../../locale.ts'
import { sum } from '../base.ts'
import {
  dot,
  eigen,
  gram,
  identity,
  inverse,
  matrix,
  multiply,
  spd,
  transpose,
  type Matrix,
} from '../matrix.ts'

/** @inline */
export type Rotation = 'none' | 'varimax' | 'promax' | 'geominQ' | 'oblimin'

function polar(a: Matrix) {
  const { values, vectors } = eigen(gram(transpose(a)))
  const scale = values.map(Math.sqrt)
  if (!(scale[scale.length - 1] > 1e-12 * scale[0]))
    throw new Error(
      tx('旋转矩阵奇异，请减少因子数', 'Singular rotation matrix. Reduce the number of factors'),
    )
  const u = multiply(a, vectors).map((row) => row.map((v, j) => v / scale[j]))
  return { basis: multiply(u, transpose(vectors)), size: sum(scale) }
}

function varimax(a: Matrix) {
  const p = a.length
  let load = a,
    previous = 0
  for (let i = 0; i < 1000; i++) {
    const means = transpose(load).map((col) => dot(col, col) / p)
    const gradient = load.map((row) => row.map((v, j) => v * (v * v - means[j])))
    const { basis, size } = polar(multiply(transpose(a), gradient))
    load = multiply(a, basis)
    if (size < previous * 1.00001) return load
    previous = size
  }
  throw new Error(tx('Varimax 旋转未收敛', 'Varimax rotation failed to converge'))
}

type Criterion = 'varimax' | 'oblimin' | 'geominQ'

function criterion(load: Matrix, method: Criterion) {
  const k = load[0].length
  const means = method === 'varimax' ? transpose(load).map((col) => dot(col, col) / col.length) : []
  let value = 0
  const gradient = load.map((row) => {
    if (method === 'geominQ') {
      const geo = Math.exp(row.reduce((s, v) => s + Math.log(v * v + 0.01), 0) / k)
      value += geo
      return row.map((v) => (2 * geo * v) / (k * (v * v + 0.01)))
    }
    const len = dot(row, row)
    return row.map((v, j) => {
      if (method === 'varimax') {
        const centered = v * v - means[j]
        value -= 0.25 * centered * centered
        return -v * centered
      }
      const other = len - v * v
      value += (v * v * other) / 4
      return v * other
    })
  })
  return { value, gradient }
}

// 在正交群或单位列向量曲面上投影梯度，以 Barzilai–Borwein 步长和非单调线搜索选步。
function projected(a: Matrix, method: Criterion, start?: Matrix) {
  const k = a[0].length,
    orthogonal = method === 'varimax'
  const recent: number[] = []
  let t = start ?? identity(k),
    previous: Matrix | undefined,
    last: Matrix | undefined
  function state(b: Matrix) {
    const inv = orthogonal ? undefined : inverse(b)
    const load = multiply(a, inv ? transpose(inv) : b)
    return { load, inv, ...criterion(load, method) }
  }
  let current = state(t)
  for (let iter = 0; iter < 2000; iter++) {
    const { gradient, load, value, inv } = current
    const g = inv
      ? transpose(multiply(multiply(transpose(load), gradient), inv)).map((r) => r.map((v) => -v))
      : multiply(transpose(a), gradient)
    const m = multiply(transpose(t), g)
    const normal = matrix(k, k, (i, j) =>
      i === j ? m[i][i] : orthogonal ? (m[i][j] + m[j][i]) / 2 : 0,
    )
    const component = multiply(t, normal)
    const tangent = matrix(k, k, (i, j) => g[i][j] - component[i][j])
    const norm = tangent.reduce((s, row) => s + dot(row, row), 0)
    if (norm < 1e-10) return { load, phi: gram(transpose(t)) }
    let step = 2
    if (previous && last) {
      let ss = 0,
        sy = 0
      for (let i = 0; i < k; i++)
        for (let j = 0; j < k; j++) {
          const delta = t[i][j] - previous[i][j]
          ss += delta * delta
          sy += delta * (tangent[i][j] - last[i][j])
        }
      step = Math.min(20, Math.max(1e-10, ss / Math.abs(sy)))
    }
    recent.push(value)
    if (recent.length > 10) recent.shift()
    const target = Math.max(...recent)
    previous = t
    last = tangent
    for (let attempt = 0; attempt < 25; attempt++, step /= 2) {
      const next = matrix(k, k, (i, j) => t[i][j] - step * tangent[i][j])
      const unit = orthogonal
        ? polar(next).basis
        : transpose(
            transpose(next).map((col) => {
              const length = Math.sqrt(dot(col, col))
              return col.map((v) => v / length)
            }),
          )
      const candidate = state(unit)
      if (candidate.value <= target - 0.5 * step * norm) {
        t = unit
        current = candidate
        break
      }
    }
    if (t === previous) break
  }
  throw new Error(
    tx(
      '旋转未收敛，请检查因子相关或更换旋转方法',
      'Rotation failed to converge. Check factor correlations or try another rotation',
    ),
  )
}

function bestStart(a: Matrix, method: 'oblimin' | 'geominQ', normal: () => number) {
  const k = a[0].length
  let best: ReturnType<typeof projected> | undefined
  let count = -1,
    complexity = Infinity
  for (let b = 0; b < 20; b++) {
    const cols: Matrix = []
    for (let j = 0; j < k; j++) {
      const v = Array.from({ length: k }, normal)
      for (const col of cols) {
        const projection = dot(v, col)
        for (let i = 0; i < k; i++) v[i] -= projection * col[i]
      }
      const length = Math.sqrt(dot(v, v))
      cols.push(v.map((x) => x / length))
    }
    let solution
    try {
      solution = projected(a, method, b === 0 ? identity(k) : transpose(cols))
    } catch {
      continue
    }
    let simple = 0,
      score = 0
    for (const row of solution.load) {
      const squares = row.map((v) => v * v)
      for (const v of row) if (Math.abs(v) < 0.15) simple++
      score += sum(squares) ** 2 / (dot(squares, squares) || 1)
    }
    if (simple > count || (simple === count && score < complexity)) {
      best = solution
      count = simple
      complexity = score
    }
  }
  if (!best)
    throw new Error(
      tx(
        '没有收敛的斜交旋转，请减少因子数或改用正交旋转',
        'Oblique rotation failed to converge. Extract fewer factors or use an orthogonal rotation',
      ),
    )
  return best
}

function transform(a: Matrix, rotation: Rotation, normal?: () => number) {
  const k = a[0].length
  if (k === 1 || rotation === 'none') return { load: a, phi: identity(k) }
  if (rotation === 'oblimin' || rotation === 'geominQ')
    return normal ? bestStart(a, rotation, normal) : projected(a, rotation)
  const lengths = a.map((row) => Math.sqrt(dot(row, row)) || 1)
  const weighted = a.map((row, i) => row.map((v) => v / lengths[i]))
  const scaled = rotation === 'varimax' ? varimax(weighted) : projected(weighted, 'varimax').load
  if (rotation === 'varimax')
    return { load: scaled.map((row, i) => row.map((v) => v * lengths[i])), phi: identity(k) }
  // Kaiser 归一化的 Promax。以四次幂目标做斜交 Procrustes 变换，再恢复原题尺度。
  const target = scaled.map((row) => row.map((v) => v * Math.abs(v) ** 3))
  const xt = transpose(scaled)
  const fit = multiply(spd(gram(xt)).inverse, multiply(xt, target))
  const covariance = gram(inverse(fit))
  const scale = covariance.map((row, i) => Math.sqrt(row[i]))
  const phi = matrix(k, k, (i, j) => covariance[i][j] / (scale[i] * scale[j]))
  const load = multiply(scaled, fit).map((row, i) => row.map((v, j) => v * scale[j] * lengths[i]))
  return { load, phi }
}

export function rotate(a: Matrix, rotation: Rotation, normal?: () => number) {
  const result = transform(a, rotation, normal)
  const signs = transpose(result.load).map((col) => (sum(col) < 0 ? -1 : 1))
  const structure = transpose(multiply(result.load, result.phi))
  const contribution = transpose(result.load).map((col, i) => dot(col, structure[i]))
  const order = contribution.map((_, i) => i).toSorted((i, j) => contribution[j] - contribution[i])
  const phi = order.map((i) => order.map((j) => result.phi[i][j] * signs[i] * signs[j]))
  const load = result.load.map((row) => order.map((i) => signs[i] * row[i]))
  return { load, phi, variance: order.map((i) => contribution[i]) }
}
