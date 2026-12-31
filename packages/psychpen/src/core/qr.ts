/**
 * Yield between computation steps and resume when the promise resolves.
 *
 * 在计算步骤间暂停，等待 Promise 完成后继续。
 *
 * @inline
 */
export type Checkpoint = () => Promise<void>

// Compensating once per block limits spurious residuals at low cost in bootstrap fits.
export function product(x: Float64Array, y: Float64Array, start: number) {
  let sum = 0,
    correction = 0
  for (let i = start; i < x.length;) {
    const stop = Math.min(i + 16, x.length)
    let chunk = 0
    for (; i < stop; i++) chunk += x[i] * y[i]
    const value = chunk - correction
    const next = sum + value
    correction = next - sum - value
    sum = next
  }
  return sum
}

export function reflect(columns: Float64Array[], i: number, tolerance = 1e-14) {
  const n = columns[0].length
  const x = columns[i]
  let previous = 0
  for (let j = 0; j < i; j++) previous += x[j] ** 2
  const remaining = product(x, x, i)
  // On squared norms, 1e−14 matches the relative rank tolerance of 1e−7 in R’s lm.fit.
  if (!(remaining > tolerance * (previous + remaining))) return false
  const diagonal = (x[i] < 0 ? 1 : -1) * Math.sqrt(remaining)
  x[i] -= diagonal
  const scale = -1 / (diagonal * x[i])
  for (let j = i + 1; j < columns.length; j++) {
    const y = columns[j]
    const weight = product(x, y, i) * scale
    for (let r = i; r < n; r++) y[r] -= weight * x[r]
  }
  x[i] = diagonal
  x.fill(0, i + 1)
  return true
}

/**
 * Solve Rb = y using the first p rows of a column-wise upper triangular matrix.
 *
 * 用按列存储的上三角矩阵 R 的前 p 行求解 Rb = y。
 */
export function solveUpper(columns: Float64Array[], y: Float64Array, p: number) {
  const b = new Float64Array(p)
  for (let i = p - 1; i >= 0; i--) {
    let value = y[i]
    for (let j = i + 1; j < p; j++) value -= columns[j][i] * b[j]
    b[i] = value / columns[i][i]
  }
  return b
}

/**
 * Factor the first p columns in place by Householder QR and apply Qᵀ to the remaining columns.
 * Return `false` on rank deficiency. Otherwise the first p response entries are projection coordinates.
 *
 * 用 Householder QR 原地分解前 p 列，其余列左乘 Qᵀ。
 * 秩不足时返回 `false`。成功时各响应列的前 p 项为投影坐标。
 */
export async function project(columns: Float64Array[], p: number, pause: Checkpoint) {
  for (let i = 0; i < p; i++) {
    if (!reflect(columns, i)) return false
    await pause()
  }
  return true
}
