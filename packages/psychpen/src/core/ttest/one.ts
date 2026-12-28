import { tx } from '../../locale.ts'
import { inferT, sampleStats, type Alternative } from './inference.ts'

/**
 * One sample Student's t-test
 *
 * 单样本 t 检验
 */
export class OneSampleTTest {
  /**
	 * One sample Student's t-test
	 *
	 * 单样本 t 检验
	 * @param data numbers
	 * @param mu population mean
	 * @param alternative two.sided (default), less or greater
	 * @param alpha significance level (default is 0.05) (only for confidence interval)
	 * @returns t test result
	 * @example
	 * ```typescript

	 * const data = [1, 2, 3, 4, 5]
	 * const mu = 3
	 * const ttest = new OneSampleTTest(data, mu)
	 * console.log(ttest.p, ttest.t)
	 * ```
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
   * Confidence interval (for given alpha)
   *
   * 置信区间 (给定显著性水平)
   */
  ci: [number, number]
  /**
   * alpha significance level
   *
   * 显著性水平
   */
  alpha: number
  /**
   * coefficient of determination (R^2)
   *
   * 测定系数 (R^2)
   */
  r2: number
  /**
   * Two side or not
   *
   * 是否双侧检验
   */
  twoside: boolean
  /**
   * Population mean
   *
   * 总体均值/检验均值
   */
  mu: number
  /**
   * Sample mean
   *
   * 样本均值
   */
  mean: number
  /**
   * Sample standard deviation
   *
   * 样本标准差
   */
  std: number
  /**
   * Standard error of the mean
   *
   * 标准误
   */
  sem: number
  /**
   * Degree of freedom
   *
   * 自由度
   */
  df: number
  /**
   * t value
   *
   * t 值
   */
  t: number
  /**
   * p value
   *
   * 显著性水平
   */
  p: number
  /**
   * Cohen's d
   *
   * 效应量 Cohen's d
   */
  cohenD: number
}
