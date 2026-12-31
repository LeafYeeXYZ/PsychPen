import { tx } from '../../locale.ts'
import { dot, inverse, matrix, multiply, transpose, type Matrix } from '../matrix.ts'

// Hungarian assignment on 1 − |Tucker|. Matching columns greedily can reuse the same factor.
function match(scores: Matrix) {
  const k = scores.length
  const u = new Float64Array(k + 1),
    v = new Float64Array(k + 1)
  const owner = new Int32Array(k + 1),
    previous = new Int32Array(k + 1)
  for (let i = 1; i <= k; i++) {
    owner[0] = i
    const distance = new Float64Array(k + 1).fill(Infinity)
    const used = new Uint8Array(k + 1)
    let j = 0
    do {
      used[j] = 1
      const row = owner[j]
      let delta = Infinity,
        next = 0
      for (let h = 1; h <= k; h++) {
        if (used[h]) continue
        const cost = 1 - Math.abs(scores[row - 1][h - 1]) - u[row] - v[h]
        if (cost < distance[h]) {
          distance[h] = cost
          previous[h] = j
        }
        if (distance[h] < delta) {
          delta = distance[h]
          next = h
        }
      }
      for (let h = 0; h <= k; h++) {
        if (used[h]) {
          u[owner[h]] += delta
          v[h] -= delta
        } else distance[h] -= delta
      }
      j = next
    } while (owner[j])
    do {
      const h = previous[j]
      owner[j] = owner[h]
      j = h
    } while (j)
  }
  const order = Array<number>(k)
  for (let j = 1; j <= k; j++) order[owner[j] - 1] = j - 1
  return order
}

function unitColumns(a: Matrix, p: number, k: number) {
  if (!p || !k || a.length !== p || a.some((row) => !Array.isArray(row) || row.length !== k))
    throw new RangeError(
      tx('载荷矩阵的维度须一致且非空', 'Use nonempty loading matrices of equal dimensions'),
    )
  return transpose(a).map((col) => {
    const max = col.reduce((largest, x) => Math.max(largest, Math.abs(x)), 0)
    if (!max || !col.every(Number.isFinite))
      throw new RangeError(
        tx('载荷须有限，且各列不能全为零', 'Use finite loadings with no all-zero columns'),
      )
    const scaled = col.map((x) => x / max)
    const length = Math.sqrt(dot(scaled, scaled))
    return scaled.map((x) => x / length)
  })
}

/**
 * Compare factor patterns by Tucker congruence. Both matrices require finite loadings and no all-zero columns.
 * `matrix` contains signed Tucker coefficients, with reference factors in rows and candidate factors in columns.
 * `order` gives the zero-based candidate columns maximizing the sum of absolute coefficients.
 * `signs` and `coefficients` give their direction corrections and resulting congruence in reference order.
 * `aligned` applies these permutations and signs to the candidate without changing its rotation.
 *
 * 用 Tucker 一致性系数比较因子模式。两个矩阵的载荷都须为有限数，且不能有全为零的列。
 * `matrix` 为带符号的 Tucker 一致性系数，行对应参考因子，列对应待比较因子。
 * `order` 给出使系数绝对值之和最大的待比较列号，从 0 开始。
 * `signs` 和 `coefficients` 按参考顺序给出方向修正符号及修正后的一致性系数。
 * `aligned` 为待比较矩阵调整列序和方向后的结果，旋转方式不变。
 *
 * @param reference - Reference pattern with items in rows and factors in columns.
 *
 * 参考模式矩阵，每行对应一道题，每列对应一个因子。
 * @param candidate - Pattern to align, with the same dimensions and item order as `reference`.
 *
 * 待对齐的模式矩阵，维度及题目顺序须与 `reference` 一致。
 */
export function tuckerCongruence(reference: Matrix, candidate: Matrix) {
  const p = reference.length,
    k = reference[0]?.length
  const a = unitColumns(reference, p, k),
    b = unitColumns(candidate, p, k)
  const scores = matrix(k, k, (i, j) => Math.min(1, Math.max(-1, dot(a[i], b[j]))))
  const order = match(scores)
  const signs = order.map((j, i) => (scores[i][j] < 0 ? -1 : 1))
  const coefficients = order.map((j, i) => Math.abs(scores[i][j]))
  const aligned = candidate.map((row) => order.map((j, i) => row[j] * signs[i]))
  return { matrix: scores, order, signs, coefficients, aligned }
}

// The orthogonal Procrustes solution is the polar factor of the cross-product.
// Newton iteration avoids squaring its condition number in a Gram matrix.
export function procrustes(reference: Matrix, candidate: Matrix) {
  let q = multiply(transpose(candidate), reference)
  const k = q.length
  for (let attempt = 0; attempt < 50; attempt++) {
    const inv = inverse(q)
    let delta = 0
    q = matrix(k, k, (i, j) => {
      const step = (inv[j][i] - q[i][j]) / 2
      delta = Math.max(delta, Math.abs(step))
      return q[i][j] + step
    })
    if (delta < 2e-15) return multiply(candidate, q)
  }
  throw new Error(tx('无法对齐因子方向', 'Could not align the factor axes'))
}
