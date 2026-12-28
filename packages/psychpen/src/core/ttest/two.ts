import { tx } from '../../locale.ts'
import { mean, ss, std } from '../base.ts'
import { inferT, type Alternative } from './inference.ts'

/**
 * Two sample Student's t-test
 *
 * 独立样本 t 检验
 */
export class TwoSampleTTest {
  /**
	 * Two sample Student's t-test
	 *
	 * 独立样本 t 检验
	 * @param a numbers array a
	 * @param b numbers array b
	 * @param alternative two.sided (default), less or greater
	 * @param mu population mean difference (default is 0)
	 * @param alpha significance level (default is 0.05) (only for confidence interval)
	 * @returns t test result
	 * @example
	 * ```typescript

	 * const a = [1, 2, 3, 4, 5]
	 * const b = [6, 7, 8, 9, 10]
	 * const ttest = new TwoSampleTTest(a, b)
	 * console.log(ttest.p, ttest.t)
	 * ```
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
    this.dfA = a.length - 1
    this.dfB = b.length - 1
    this.meanA = mean(a)
    this.meanB = mean(b)
    this.meanDiff = this.meanA - this.meanB
    this.stdA = std(a, true, this.meanA)
    this.stdB = std(b, true, this.meanB)
    this.df = this.dfA + this.dfB
    const ssA = ss(a, this.meanA)
    const ssB = ss(b, this.meanB)
    const variance = (ssA + ssB) / this.df
    this.sem = Math.sqrt(variance * (1 / a.length + 1 / b.length))
    const result = inferT(this.meanDiff, mu, this.sem, this.df, alpha, alternative)
    this.t = result.t
    this.p = result.p
    this.ci = result.ci
    this.cohenD = (this.meanDiff - this.mu) / Math.sqrt(variance)
    this.r2 = this.t ** 2 / (this.t ** 2 + this.df)
  }
  /**
   * Degree of freedom of group a
   *
   * 组 a 的自由度
   */
  dfA: number
  /**
   * Degree of freedom of group b
   *
   * 组 b 的自由度
   */
  dfB: number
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
   * population mean difference
   *
   * 总体均值差异
   */
  mu: number
  /**
   * Two side or not
   *
   * 是否双侧检验
   */
  twoside: boolean
  /**
   * Mean difference
   *
   * 均值差异
   */
  meanDiff: number
  /**
   * Sample mean a
   *
   * 样本均值 a
   */
  meanA: number
  /**
   * Sample mean b
   *
   * 样本均值 b
   */
  meanB: number
  /**
   * Sample standard deviation a
   *
   * 样本标准差 a
   */
  stdA: number
  /**
   * Sample standard deviation b
   *
   * 样本标准差 b
   */
  stdB: number
  /**
   * Standard error of the mean difference
   *
   * 合并标准误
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
   * p 值
   */
  p: number
  /**
   * Cohen's d
   *
   * 效应量 Cohen's d
   */
  cohenD: number
}
