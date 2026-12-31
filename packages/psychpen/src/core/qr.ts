import { qrKernel } from './kernels.ts'
import { wasm } from './wasm.ts'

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
  const m = columns.length
  const n = columns[0]?.length ?? 0
  const kernel =
    p >= 8 && n * m * p >= 500_000 && n * m <= 8_388_608
      ? wasm(qrKernel, n * m * 8, 'reflect')
      : undefined
  if (kernel) {
    const matrix = new Float64Array(kernel.memory.buffer, kernel.base, n * m)
    for (let j = 0; j < m; j++) matrix.set(columns[j], j * n)
    let done = 0
    try {
      while (done < p) {
        if (!kernel.reflect(kernel.base, n, m, done)) return false
        done++
        await pause()
      }
      return true
    } finally {
      for (let j = 0; j < m; j++) {
        const count = j < done ? j + 1 : n
        columns[j].set(matrix.subarray(j * n, j * n + count))
        if (j < done) columns[j].fill(0, count)
      }
    }
  }
  for (let i = 0; i < p; i++) {
    if (!reflect(columns, i)) return false
    await pause()
  }
  return true
}
