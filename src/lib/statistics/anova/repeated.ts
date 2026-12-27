import { sp, sum } from '../base.ts'
import { c2p, f2p, t2p } from '../distribution/index.ts'

export function pairedDifference(a: number[], b: number[]) {
  const n = a.length
  let total = 0,
    compensation = 0
  // 异号差值相加时补回低位。再用残差和修正围绕浮点均值的平方和。
  for (let i = 0; i < n; i++) {
    const delta = a[i] - b[i]
    const next = total + delta
    compensation += Math.abs(total) >= Math.abs(delta) ? total - next + delta : delta - next + total
    total = next
  }
  const diff = (total + compensation) / n
  let residual = 0,
    squares = 0
  for (let i = 0; i < n; i++) {
    const d = a[i] - b[i] - diff
    residual += d
    squares += d ** 2
  }
  const variance = Math.max(0, squares - residual ** 2 / n) / (n - 1)
  const se = Math.sqrt(variance / n)
  const t = se > 0 ? diff / se : NaN
  return { diff, variance, se, t, p: se > 0 ? t2p(t, n - 1) : NaN }
}

// 双中心化矩阵的行和为零。前 k−1 行张成的体积乘 √k 等于非零特征值之积。
// 对行作正交化并累加对数，避免小行列式下溢。
function logProduct(matrix: Float64Array[]) {
  const k = matrix.length
  let log = Math.log(k) / 2
  for (let i = 0; i < k - 1; i++) {
    const row = matrix[i]
    const original = sp(row, row, [0, 0])
    for (let j = 0; j < i; j++) {
      const basis = matrix[j]
      const dot = sp(row, basis, [0, 0])
      for (let h = 0; h < k; h++) row[h] -= dot * basis[h]
    }
    const squared = sp(row, row, [0, 0])
    // 某次测量恰好等于逐人均值时，整行都可能只是舍入误差。矩阵已归一化到平均特征值 1。
    if (squared <= Math.max(1, original) * 1e-14) return NaN
    log += Math.log(squared) / 2
    const length = Math.sqrt(squared)
    for (let h = 0; h < k; h++) row[h] /= length
  }
  return log
}

/** 复用配对差值方差矩阵 D。−HDH/2 即正交于均值方向的协方差矩阵。
 * 混合设计汇总各组差值的组内平方和，统一比例不影响 W 和 ε。 */
export function sphere(distances: Float64Array[], residualDf?: number) {
  const k = distances.length,
    d = k - 1
  const means = distances.map((row) => sum(row) / k)
  const grand = sum(means) / k
  const scale = (k * grand) / 2 / d
  if (!(scale > 0)) return { w: NaN, p: NaN, gg: NaN }
  const matrix = Array.from({ length: k }, () => new Float64Array(k))
  let squares = 0
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const value = (means[i] + means[j] - distances[i][j] - grand) / (2 * scale)
      matrix[i][j] = value
      squares += value ** 2
    }
  }
  const gg = Math.min(1, Math.max(1 / d, d / squares))
  if (residualDf === undefined || residualDf < d) return { w: NaN, p: NaN, gg }
  const logW = Math.min(0, logProduct(matrix))
  if (!Number.isFinite(logW)) return { w: NaN, p: NaN, gg }
  // 与 stats::mauchly.test 的二阶近似一致，k 为原始测量数，d 为对比数。
  const rho = 1 - (2 * d ** 2 + d + 2) / (6 * d * residualDf)
  const weight =
    ((d + 2) * (d - 1) * (d - 2) * (2 * d ** 3 + 6 * d ** 2 + 3 * k + 2)) /
    (288 * (residualDf * d * rho) ** 2)
  const z = -residualDf * rho * logW
  const df = (d * (d + 1)) / 2 - 1
  const tail = c2p(z, df)
  return { w: Math.exp(logW), p: tail + weight * (c2p(z, df + 4) - tail), gg }
}

export function sphericity(distances: Float64Array[], n: number, f: number) {
  const d = distances.length - 1
  const { w, p, gg } = sphere(distances, n - 1)
  const estimate = (n * d * gg - 2) / (d * (n - 1 - d * gg))
  const hf = Number.isFinite(estimate) && estimate >= gg ? Math.min(1, estimate) : NaN
  const corrections = [gg, hf].map((epsilon) => {
    const df1 = d * epsilon,
      df2 = df1 * (n - 1)
    return { epsilon, df1, df2, p: Number.isFinite(epsilon) ? f2p(f, df1, df2) : NaN }
  })
  return { w, p, corrections }
}
