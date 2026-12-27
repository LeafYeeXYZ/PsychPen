export type Checkpoint = () => Promise<void>

// 完全拟合时，长列内积的累积误差会留在残差中，进而产生虚假的巨大 F。
function product(x: Float64Array, y: Float64Array, start: number) {
  let sum = 0,
    correction = 0
  for (let i = start; i < x.length; i++) {
    const value = x[i] * y[i] - correction
    const next = sum + value
    correction = next - sum - value
    sum = next
  }
  return sum
}

/** 按列存储，原地对前 p 列做 Householder QR。其余列同步左乘 Qᵀ。
 * 上三角保留 R，响应的前 p 项为投影坐标，余下各项用于残差平方和与叉积。 */
export async function project(columns: Float64Array[], p: number, pause: Checkpoint) {
  const n = columns[0].length
  for (let i = 0; i < p; i++) {
    const x = columns[i]
    let previous = 0
    for (let j = 0; j < i; j++) previous += x[j] ** 2
    const remaining = product(x, x, i)
    // 与 lm.fit、summary.manova 的 1e−7 相对秩容差一致。
    if (!(remaining > 1e-14 * (previous + remaining))) return false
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
    await pause()
  }
  return true
}
