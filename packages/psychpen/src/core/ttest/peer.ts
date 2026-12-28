import { tx } from '../../locale.ts'
import { inferT, sampleStats, type Alternative } from './inference.ts'

/**
 * Peer sample Student's t-test
 *
 * 配对样本 t 检验
 */
export class PeerSampleTTest {
  /**
	 * Peer sample Student's t-test
	 *
	 * 配对样本 t 检验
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
	 * const ttest = new PeerSampleTTest(a, b)
	 * console.log(ttest.p, ttest.t)
	 * ```
	 * @throws {Error} 两个变量的有效记录数须相同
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
    this.stdDiff = change.sd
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
   * Population mean difference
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
   * Mean of difference
   *
   * 差异的均值
   */
  meanDiff: number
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
   * Sample standard deviation of difference
   *
   * 差异的标准差
   */
  stdDiff: number
  /**
   * Degree of freedom
   *
   * 自由度
   */
  df: number
  /**
   * Standard error of the mean difference
   *
   * 标准误
   */
  sem: number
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
