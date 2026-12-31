import { sp, sum } from '../base.ts'
import { c2p, f2p, t2p } from '../distribution/index.ts'

/**
 * Test whether the mean paired difference `a[i] − b[i]` is zero.
 *
 * 检验配对差值 `a[i] − b[i]` 的均值是否为零。
 *
 * @param a - First measurement for at least two participants.
 *
 * 至少两名被试的第一次测量值。
 *
 * @param b - Second measurement for the same participants in matching order.
 *
 * 同一批被试按相同顺序排列的第二次测量值。
 *
 * @returns Mean difference, sample variance, standard error, t statistic and two-sided p-value. With zero variance, `t` and `p` are `NaN`.
 *
 * 平均差值、差值的样本方差、标准误、t 统计量和双侧 p 值。差值方差为零时，`t` 和 `p` 均为 `NaN`。
 */
export function pairedDifference(a: number[], b: number[]) {
  const n = a.length
  let total = 0,
    compensation = 0
  // Compensate for cancellation between paired differences of opposite signs.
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

// Double centering forces zero row sums. For rank k − 1 the product of nonzero
// eigenvalues is √k times the volume spanned by the first k − 1 rows.
// Sum log lengths to avoid underflow.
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
    // A condition equal to each participant’s mean can leave only roundoff in this row.
    if (squared <= Math.max(1, original) * 1e-14) return NaN
    log += Math.log(squared) / 2
    const length = Math.sqrt(squared)
    for (let h = 0; h < k; h++) row[h] /= length
  }
  return log
}

// Double centering converts pairwise difference variances to contrast covariance.
// A common scale cancels in W and ε, so pooled sums of squares also work.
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
  // The second-order approximation in stats::mauchly.test uses k occasions and d contrasts.
  const rho = 1 - (2 * d ** 2 + d + 2) / (6 * d * residualDf)
  const weight =
    ((d + 2) * (d - 1) * (d - 2) * (2 * d ** 3 + 6 * d ** 2 + 3 * k + 2)) /
    (288 * (residualDf * d * rho) ** 2)
  const z = -residualDf * rho * logW
  const df = (d * (d + 1)) / 2 - 1
  const tail = c2p(z, df)
  return { w: Math.exp(logW), p: tail + weight * (c2p(z, df + 4) - tail), gg }
}

/**
 * Compute Mauchly’s test and corrections for a repeated-measures F test.
 *
 * 计算 Mauchly 球形性检验及重复测量 F 检验的校正结果。
 *
 * @param distances - Symmetric matrix of paired-difference variances for at least three conditions, with zeros on the diagonal.
 *
 * 至少三个条件下两两配对差值方差构成的对称矩阵，对角线为零。
 *
 * @param n - Number of participants measured in every condition.
 *
 * 在所有条件下均有测量值的被试人数。
 *
 * @param f - Uncorrected F statistic for the condition effect.
 *
 * 条件效应未经校正的 F 统计量。
 *
 * @returns Mauchly’s W and p-value, then Greenhouse–Geisser and Huynh–Feldt corrections in that order.
 *
 * Mauchly 检验的 W 和 p 值，以及依次排列的 Greenhouse–Geisser 和 Huynh–Feldt 校正结果。
 */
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
