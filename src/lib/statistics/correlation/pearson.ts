import { corr } from '../base.ts'
import { p2z, t2p } from '../distribution/index.ts'

/**
 * Pearson correlation test
 * Note: if you just want to calculate the correlation coefficient, use `corr` function directly
 *
 * Pearson 相关的显著性检验
 * 注意：如果只想计算相关系数，直接使用 `corr` 函数即可
 */
export class PearsonCorrTest {
  /**
	 * Pearson correlation test
	 * Note: if you just want to calculate the correlation coefficient, use `corr` function directly
	 *
	 * Pearson 相关的显著性检验
	 * 注意：如果只想计算相关系数，直接使用 `corr` 函数即可
	 * @param x numbers array x
	 * @param y numbers array y
	 * @param alpha significance level (default is 0.05) (only for confidence interval)
	 * @returns Pearson correlation test result
	 * @example
	 * ```typescript

	 * const x = [1, 2, 3, 4, 5]
	 * const y = [6, 7, 8, 9, 10]
	 * const corr = new PearsonCorrTest(x, y)
	 * console.log(corr.r, corr.t, corr.p)
	 * ```
	 * @throws {Error} 两个变量的有效记录数须相同
	 */
  constructor(x: number[], y: number[], alpha = 0.05) {
    if (x.length !== y.length) {
      throw new Error('两个变量的有效记录数须相同')
    }
    this.alpha = alpha
    this.df = x.length - 2
    if (x.length < 3) throw new Error('相关检验至少需要三对完整记录')
    const r = corr(x, y)
    if (!Number.isFinite(r)) throw new Error('变量缺少变异，无法计算相关系数')
    this.r = Math.min(1, Math.max(-1, r))
    this.r2 = this.r ** 2
    this.t = this.r * Math.sqrt(this.df / (1 - this.r2))
    this.p = t2p(this.t, this.df)
    // 三对观测可以计算相关系数及 t 检验，Fisher 区间则至少需要四对。
    if (x.length < 4) {
      this.ci = undefined
      return
    }
    const fisherZ = Math.atanh(this.r)
    const delta = p2z(1 - alpha / 2) / Math.sqrt(x.length - 3)
    this.ci = [Math.tanh(fisherZ - delta), Math.tanh(fisherZ + delta)]
  }
  /**
   * Pearson correlation coefficient
   *
   * Pearson 相关系数
   */
  r: number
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
   * Confidence interval (for given alpha)
   *
   * 置信区间 (给定显著性水平)
   */
  ci: [number, number] | undefined
  /**
   * alpha significance level
   *
   * 显著性水平
   */
  alpha: number
  /**
   * Degree of freedom
   *
   * 自由度
   */
  df: number
  /**
   * Coefficient of determination (R^2)
   *
   * 测定系数 (R^2)
   */
  r2: number
}
