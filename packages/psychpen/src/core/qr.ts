/** @inline */
export type Checkpoint = () => Promise<void>

// 每 16 项做一次补偿求和，减少 Bootstrap 内层循环开销，并限制长列累积误差造成的虚假残差。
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

// Worker 的重复拟合复用同一反射步骤，无需为每个预测变量排入微任务。
export function reflect(columns: Float64Array[], i: number, tolerance = 1e-14) {
  const n = columns[0].length
  const x = columns[i]
  let previous = 0
  for (let j = 0; j < i; j++) previous += x[j] ** 2
  const remaining = product(x, x, i)
  // 与 lm.fit、summary.manova 的 1e−7 相对秩容差一致。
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

/** 以列存放上三角 R，从前 p 行求解 Rb = y。 */
export function solveUpper(columns: Float64Array[], y: Float64Array, p: number) {
  const b = new Float64Array(p)
  for (let i = p - 1; i >= 0; i--) {
    let value = y[i]
    for (let j = i + 1; j < p; j++) value -= columns[j][i] * b[j]
    b[i] = value / columns[i][i]
  }
  return b
}

/** 按列存储，原地对前 p 列做 Householder QR。其余列同步左乘 Qᵀ。
 * 上三角保留 R，响应的前 p 项为投影坐标，余下各项用于残差平方和与叉积。 */
export async function project(columns: Float64Array[], p: number, pause: Checkpoint) {
  for (let i = 0; i < p; i++) {
    if (!reflect(columns, i)) return false
    await pause()
  }
  return true
}
