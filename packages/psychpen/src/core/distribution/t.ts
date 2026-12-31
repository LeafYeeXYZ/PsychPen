import { betaCritical, betaTail, logFTailConstant, upperRegGamma } from './utils.ts'
import { p2z } from './z.ts'

/**
 * Returns the two-sided p-value for Student’s t statistic by default.
 *
 * 默认返回 Student t 统计量的双侧 p 值。
 *
 * @param t - Observed t statistic. Both signs give the same probability.
 *
 * 观测到的 t 统计量，正负号不影响结果。
 *
 * @param df - Positive degrees of freedom.
 *
 * 自由度，须为正数。
 *
 * @param twoside - Set to `false` for the upper-tail probability at `|t|`, regardless of sign.
 *
 * 设为 `false` 时取 `|t|` 处的右尾概率，与 t 的正负无关。
 */
export function t2p(t: number, df: number, twoside = true): number {
  if (df <= 0) {
    throw new Error('degree of freedom must be greater than 0')
  }
  const x: number = Math.abs(t)
  if (x === Number.POSITIVE_INFINITY) {
    return 0
  }
  if (x === 0 && twoside) {
    return 1
  }
  if (x === 0 && !twoside) {
    return 0.5
  }
  // For df = 2, rationalizing 1 − x/q avoids cancellation and squaring a large x.
  let p
  if (df === Infinity) p = upperRegGamma(0.5, (x * x) / 2)
  else if (df === 1) p = (2 / Math.PI) * Math.atan(1 / x)
  else if (df === 2) {
    const q = Math.hypot(x, Math.SQRT2)
    p = x < 1 ? 1 - x / q : 2 / q / (q + x)
  } else if (x > 1e100 && df < 4) {
    p = Math.exp(logFTailConstant(0.5, df / 2) - df * Math.log(x))
  } else p = betaTail(0.5, df / 2, (x * x) / df)
  return twoside ? p : p / 2
}

/**
 * Returns the upper critical value for a two-sided t test by default.
 *
 * 默认返回双侧 t 检验的上侧临界值。
 *
 * @param p - Probability in [0, 1].
 *
 * 概率，取值范围为 [0, 1]。
 *
 * @param df - Positive degrees of freedom.
 *
 * 自由度，须为正数。
 *
 * @param twoside - The upper-tail probability is `p / 2` if true and `p` otherwise.
 *
 * 双侧检验取 `p / 2` 为右尾概率，单侧检验取 `p`。
 */
export function p2t(p: number, df: number, twoside = true): number {
  if (df <= 0) {
    throw new Error('degree of freedom must be greater than 0')
  }
  if (!(p >= 0 && p <= 1)) throw new Error('p must be between 0 and 1')
  if (p === 0.5 && !twoside) {
    return 0
  }
  if (p === 1) {
    return twoside ? 0 : Number.NEGATIVE_INFINITY
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  // Reflect large one-sided probabilities to invert the smaller tail.
  if (!twoside && p > 0.5) return -p2t(1 - p, df, false)
  const target = twoside ? p : 2 * p
  if (df === Infinity) return -p2z(target / 2)
  if (df === 1)
    return target > 0.5
      ? Math.tan(((1 - target) * Math.PI) / 2)
      : 1 / Math.tan((target * Math.PI) / 2)
  if (df === 2) return (Math.SQRT2 * (1 - target)) / Math.sqrt(target * (2 - target))
  if (target < 1e-100 && df < 4)
    return Math.exp((logFTailConstant(0.5, df / 2) - Math.log(target)) / df)
  if (target > 0.5) return Math.sqrt(df / betaCritical(1 - target, df / 2, 0.5))
  // Two Cornish–Fisher corrections give Newton’s method a starting point near the root.
  const z = -p2z(target / 2)
  const t = z * (1 + (z * z + 1) / (4 * df) + (5 * z ** 4 + 16 * z * z + 3) / (96 * df * df))
  return Math.sqrt(
    df * betaCritical(target, 0.5, df / 2, Number.isFinite(t * t) ? (t * t) / df : 1),
  )
}
