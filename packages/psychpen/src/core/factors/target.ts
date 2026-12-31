import { tx } from '../../locale.ts'
import {
  dot,
  eigen,
  gram,
  identity,
  inverse,
  matrix,
  multiply,
  transpose,
  type Matrix,
} from '../matrix.ts'

export type Target = (number | null)[][]

function invalid() {
  return new RangeError(
    tx(
      '请手动指定因子数 k（至少为 2），每列至少给出 k − 1 个独立目标值，用 null 表示自由载荷，确保各列可区分',
      'Specify at least two factors, distinguish each factor and supply at least k − 1 independent targets per column. Use null for free loadings',
    ),
  )
}

export function validateTarget(
  target: Target | undefined,
  p: number,
  k: number,
): asserts target is Target {
  if (
    k < 2 ||
    !Array.isArray(target) ||
    target.length !== p ||
    target.some(
      (row) =>
        !Array.isArray(row) ||
        row.length !== k ||
        row.some((x) => x !== null && !Number.isFinite(x)),
    )
  )
    throw invalid()
  for (let j = 0; j < k; j++) {
    if (
      target.filter((row) => row[j] !== null).length < k - 1 ||
      target.every((row) => row[j] === 0)
    )
      throw invalid()
    for (let h = 0; h < j; h++) {
      if (
        target.every((row) => row[j] === row[h]) ||
        target.every((row) => {
          const v = row[j]
          return v === null ? row[h] === null : row[h] === -v
        })
      )
        throw invalid()
    }
  }
}

export function targetLoss(load: Matrix, target: Target) {
  let value = 0
  const gradient = load.map((row, i) =>
    row.map((x, j) => {
      const desired = target[i][j]
      const residual = desired === null ? 0 : x - desired
      value += (residual * residual) / 2
      return residual
    }),
  )
  return { value, gradient }
}

// A column with zero targets points along the least represented direction in
// the designated rows. For nonzero targets use the fitted direction instead.
function targetStarts(a: Matrix, target: Target) {
  const k = a[0].length
  const at = transpose(a)
  const spectrum = eigen(gram(at)).values
  if (!(spectrum[k - 1] > 1e-12 * spectrum[0])) throw invalid()
  const directions = Array.from({ length: k }, (_col, j) => {
    const specified = a.filter((_, i) => target[i][j] !== null)
    const { values, vectors } = eigen(gram(transpose(specified)))
    if (!(values[k - 2] > 1e-12 * values[0])) throw invalid()
    const y = target.map((row) => row[j] ?? 0)
    const rhs = at.map((col) => dot(col, y))
    const projection = transpose(vectors).map((axis, i) =>
      values[i] > 1e-12 * values[0] ? dot(axis, rhs) / values[i] : 0,
    )
    if (values[k - 1] <= 1e-12 * values[0] || dot(projection, projection) < 1e-16)
      projection[k - 1] = 1
    return vectors.map((row) => dot(row, projection))
  })
  // Start from the target directions and from opposite determinant components.
  const starts = [identity(k), matrix(k, k, (i, j) => (i === j ? (i === 0 ? -1 : 1) : 0))]
  try {
    const axes = transpose(inverse(directions)).map((col) => {
      const length = Math.sqrt(dot(col, col))
      return col.map((v) => v / length)
    })
    starts.unshift(transpose(axes))
  } catch {
    // Collinear initial directions need not imply a singular fitted solution.
  }
  return starts
}

export function targetRotation(
  a: Matrix,
  target: Target | undefined,
  solve: (target: Target, start: Matrix) => { load: Matrix; t: Matrix },
) {
  const k = a[0].length
  validateTarget(target, a.length, k)
  let best: { load: Matrix; phi: Matrix } | undefined
  let minimum = Infinity
  for (const start of targetStarts(a, target)) {
    try {
      const { load, t } = solve(target, start)
      const value = targetLoss(load, target).value
      if (value >= minimum) continue
      const phi = gram(transpose(t))
      if (!(eigen(phi).values[k - 1] > 1e-8)) continue
      best = { load, phi }
      minimum = value
      if (value < 1e-28) break
    } catch {
      // One starting frame can approach a singular transformation.
    }
  }
  if (!best)
    throw new Error(
      tx(
        '目标旋转未得到可用解，请检查目标矩阵',
        'No admissible target rotation. Check the target matrix',
      ),
    )
  const { load, phi } = best
  // A nonzero target carries a direction. Zero-only columns remain sign-indeterminate.
  const signs = transpose(load).map((col, j) =>
    target.every((row) => !row[j]) && col.reduce((s, x) => s + x, 0) < 0 ? -1 : 1,
  )
  const structure = transpose(multiply(load, phi))
  return {
    load: load.map((row) => row.map((x, j) => x * signs[j])),
    phi: matrix(k, k, (i, j) => phi[i][j] * signs[i] * signs[j]),
    variance: transpose(load).map((col, j) => dot(col, structure[j])),
  }
}
