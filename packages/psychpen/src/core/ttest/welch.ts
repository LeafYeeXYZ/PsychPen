import { tx } from '../../locale.ts'
import { inferT, independentStats, type Alternative } from './inference.ts'

/**
 * Welch’s t-test for independent samples without assuming equal variances.
 *
 * 不要求方差相等的独立样本 Welch t 检验。
 *
 * @see https://en.wikipedia.org/wiki/Welch%27s_t-test
 */
export class WelchTTest {
  /**
   * Test the mean difference using separate group variance estimates.
   *
   * 用两组各自的方差估计值检验均值差。
   *
   * @param a - At least two observations from group A.
   *
   * A 组的观测值，至少两个。
   *
   * @param b - At least two observations from group B.
   *
   * B 组的观测值，至少两个。
   *
   * @param alternative - Test direction relative to `mu` (default `two.sided`).
   *
   * 相对于 `mu` 的检验方向，默认双侧。
   *
   * @param mu - Hypothesized mean difference (A − B, default 0).
   *
   * 原假设下的均值差（A − B），默认为 0。
   *
   * @param alpha - Significance level in (0, 1) for the confidence interval (default 0.05).
   *
   * 计算置信区间所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
   */
  constructor(
    a: number[],
    b: number[],
    alternative: Alternative = 'two.sided',
    mu = 0,
    alpha = 0.05,
  ) {
    if (a.length < 2 || b.length < 2)
      throw new Error(
        tx('每组至少需要两条有效记录', 'Each group needs at least two valid observations'),
      )
    this.alpha = alpha
    this.twoside = alternative === 'two.sided'
    this.mu = mu
    const { x, y, difference, pooled } = independentStats(a, b)
    this.meanA = x.mean
    this.meanB = y.mean
    this.dfA = a.length - 1
    this.dfB = b.length - 1
    this.meanDiff = difference
    this.stdA = x.sd
    this.stdB = y.sd
    const semA = this.stdA / Math.sqrt(a.length)
    const semB = this.stdB / Math.sqrt(b.length)
    this.sem = Math.hypot(semA, semB)
    // Normalize before taking fourth powers to avoid overflow.
    this.df = 1 / ((semA / this.sem) ** 4 / this.dfA + (semB / this.sem) ** 4 / this.dfB)
    const result = inferT(this.meanDiff, mu, this.sem, this.df, alpha, alternative)
    this.t = result.t
    this.p = result.p
    this.ci = result.ci
    this.cohenD = result.delta / pooled
    this.r2 = this.t ** 2 / (this.t ** 2 + this.df)
  }
  /**
   * Degrees of freedom for group A.
   *
   * A 组自由度。
   */
  dfA: number
  /**
   * Degrees of freedom for group B.
   *
   * B 组自由度。
   */
  dfB: number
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
   * Difference in sample means (A − B).
   *
   * 样本均值差（A − B）。
   */
  meanDiff: number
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
   * Standard error of the mean difference using separate group variances.
   *
   * 用两组各自的方差计算的均值差标准误。
   */
  sem: number
  /**
   * Welch–Satterthwaite degrees of freedom.
   *
   * Welch–Satterthwaite 近似自由度。
   */
  df: number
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
   * Cohen’s d is `meanDiff − mu` divided by the pooled standard deviation.
   *
   * Cohen’s d 为 `meanDiff − mu` 除以合并标准差。
   */
  cohenD: number
}
