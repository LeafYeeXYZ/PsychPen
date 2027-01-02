import { tx } from '../../locale.ts'
import { inferT, sampleStats, type Alternative } from './inference.ts'

// If every pair admits the same change within input and subtraction roundoff,
// subtracting a nonzero null value can turn pure rounding noise into a large t.
function changesVary(a: number[], b: number[], changes: number[]) {
  let lower = -Infinity,
    upper = Infinity
  const u = Number.EPSILON / 2
  for (let i = 0; i < changes.length; i++) {
    const x = a[i],
      y = b[i],
      d = changes[i]
    const radius =
      Number.isSafeInteger(x) && Number.isSafeInteger(y) && Number.isSafeInteger(d)
        ? 0
        : u * Math.abs(x) + u * Math.abs(y) + u * Math.abs(d)
    lower = Math.max(lower, d - radius)
    upper = Math.min(upper, d + radius)
    if (lower > upper) return true
  }
  return false
}

/**
 * Paired t-test on differences `a[i] − b[i]`.
 *
 * 对差值 `a[i] − b[i]` 进行配对样本 t 检验。
 */
export class PeerSampleTTest {
  /**
   * Test the mean of paired differences against `mu`.
   *
   * 检验配对差值的均值是否等于 `mu`。
   *
   * @param a - First measurement for each of at least two pairs.
   *
   * 每对观测的第一个值，至少两对。
   *
   * @param b - Second measurements in matching order.
   *
   * 每对观测的第二个值，顺序与 `a` 一致。
   *
   * @param alternative - Test direction relative to `mu` (default `two.sided`).
   *
   * 相对于 `mu` 的检验方向，默认双侧。
   *
   * @param mu - Hypothesized mean paired difference (default 0).
   *
   * 原假设下的配对差值均值，默认为 0。
   *
   * @param alpha - Significance level in (0, 1) for the confidence interval (default 0.05).
   *
   * 计算置信区间所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
   *
   * @throws If the arrays differ in length or all paired differences are equal.
   *
   * 两数组长度不等或配对差值全相等时抛出异常。
   */
  constructor(
    a: number[],
    b: number[],
    alternative: Alternative = 'two.sided',
    mu = 0,
    alpha = 0.05,
  ) {
    const n = a.length
    if (n !== b.length) {
      throw new Error(
        tx(
          '两个变量的有效记录数须相同',
          'Both variables need the same number of valid observations',
        ),
      )
    }
    if (a.length < 2 || b.length < 2)
      throw new Error(
        tx('每组至少需要两条有效记录', 'Each group needs at least two valid observations'),
      )
    this.alpha = alpha
    this.twoside = alternative === 'two.sided'
    this.mu = mu
    this.df = a.length - 1
    const diff: number[] = []
    for (let i = 0; i < n; i++) {
      diff.push(a[i] - b[i])
    }
    const x = sampleStats(a),
      y = sampleStats(b),
      change = sampleStats(diff)
    this.meanA = x.mean
    this.meanB = y.mean
    this.meanDiff = change.mean
    this.stdA = x.sd
    this.stdB = y.sd
    this.stdDiff = changesVary(a, b, diff) ? change.sd : 0
    this.sem = this.stdDiff / Math.sqrt(n)
    const result = inferT(
      this.meanDiff,
      mu,
      this.sem,
      this.df,
      alpha,
      alternative,
      change.remainder,
    )
    this.t = result.t
    this.p = result.p
    this.ci = result.ci
    this.cohenD = result.delta / this.stdDiff
    this.r2 = this.t ** 2 / (this.t ** 2 + this.df)
  }
  /**
   * Confidence interval for the mean difference (A − B) at level `1 − alpha`.
   *
   * 均值差（A − B）的置信区间，置信水平为 `1 − alpha`。
   */
  ci: [number, number]
  /**
   * Significance level for the confidence interval.
   *
   * 计算置信区间所用的显著性水平。
   */
  alpha: number
  /**
   * Effect size R² = t² / (t² + df).
   *
   * 效应量 R² = t² / (t² + df)。
   */
  r2: number
  /**
   * Hypothesized mean difference (A − B).
   *
   * 原假设下的均值差（A − B）。
   */
  mu: number
  /**
   * True for a two-sided test.
   *
   * 双侧检验时为真。
   */
  twoside: boolean
  /**
   * Sample mean of A.
   *
   * A 的样本均值。
   */
  meanA: number
  /**
   * Sample mean of B.
   *
   * B 的样本均值。
   */
  meanB: number
  /**
   * Mean of the paired differences (A − B).
   *
   * 配对差值（A − B）的均值。
   */
  meanDiff: number
  /**
   * Sample standard deviation of A.
   *
   * A 的样本标准差。
   */
  stdA: number
  /**
   * Sample standard deviation of B.
   *
   * B 的样本标准差。
   */
  stdB: number
  /**
   * Sample standard deviation of the paired differences.
   *
   * 配对差值的样本标准差。
   */
  stdDiff: number
  /**
   * Degrees of freedom for the t-test.
   *
   * t 检验的自由度。
   */
  df: number
  /**
   * Standard error of the mean paired difference.
   *
   * 配对差值均值的标准误。
   */
  sem: number
  /**
   * Signed t statistic.
   *
   * 带符号的 t 统计量。
   */
  t: number
  /**
   * p-value for the specified alternative.
   *
   * 与检验方向对应的 p 值。
   */
  p: number
  /**
   * Cohen’s d for paired samples, `(meanDiff − mu) / stdDiff`.
   *
   * 配对样本效应量 Cohen’s d 为 `(meanDiff − mu) / stdDiff`。
   */
  cohenD: number
}
