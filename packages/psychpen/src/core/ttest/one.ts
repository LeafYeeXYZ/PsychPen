import { tx } from '../../locale.ts'
import { inferT, sampleStats, type Alternative } from './inference.ts'

/**
 * One-sample t-test against a specified mean.
 *
 * 检验总体均值是否等于指定值的单样本 t 检验。
 */
export class OneSampleTTest {
  /**
   * Test the population mean against `mu` using the sample standard deviation.
   *
   * 用样本标准差检验总体均值是否等于 `mu`。
   *
   * @param data - At least two observations.
   *
   * 至少两个观测值。
   *
   * @param mu - Hypothesized population mean.
   *
   * 原假设下的总体均值。
   *
   * @param alternative - Test direction relative to `mu` (default `two.sided`).
   *
   * 相对于 `mu` 的检验方向，默认双侧。
   *
   * @param alpha - Significance level in (0, 1) for the confidence interval (default 0.05).
   *
   * 计算置信区间所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
   */
  constructor(data: number[], mu: number, alternative: Alternative = 'two.sided', alpha = 0.05) {
    const n = data.length
    if (data.length < 2)
      throw new Error(tx('至少需要两条有效记录', 'At least two valid observations are required'))
    this.alpha = alpha
    this.mu = mu
    this.twoside = alternative === 'two.sided'
    const stats = sampleStats(data)
    this.mean = stats.mean
    this.std = stats.sd
    this.sem = this.std / Math.sqrt(n)
    this.df = n - 1
    const result = inferT(this.mean, mu, this.sem, this.df, alpha, alternative, stats.remainder)
    this.t = result.t
    this.p = result.p
    this.ci = result.ci
    this.cohenD = result.delta / this.std
    this.r2 = this.t ** 2 / (this.t ** 2 + this.df)
  }
  /**
   * Confidence interval for the population mean at level `1 − alpha`.
   *
   * 总体均值的置信区间，置信水平为 `1 − alpha`。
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
   * True for a two-sided test.
   *
   * 双侧检验时为真。
   */
  twoside: boolean
  /**
   * Hypothesized population mean.
   *
   * 原假设下的总体均值。
   */
  mu: number
  /**
   * Sample mean.
   *
   * 样本均值。
   */
  mean: number
  /**
   * Sample standard deviation.
   *
   * 样本标准差。
   */
  std: number
  /**
   * Standard error of the mean.
   *
   * 样本均值的标准误。
   */
  sem: number
  /**
   * Degrees of freedom for the t-test.
   *
   * t 检验的自由度。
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
   * Cohen’s d = `(mean − mu) / std`.
   *
   * 效应量 Cohen’s d = `(mean − mu) / std`。
   */
  cohenD: number
}
