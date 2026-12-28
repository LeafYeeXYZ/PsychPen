import { tx } from '../../locale.ts'
import { corr } from '../base.ts'
import { p2z, t2p } from '../distribution/index.ts'
import { centeredProduct, columnStats, MIN_NORMAL } from '../moments.ts'

/** 只在同一批完整观测内复用列统计量，缺失处理和行顺序由调用方统一。 */
export function pearsonSample(values: number[]) {
  const { mean: center, squares, offset } = columnStats(values)
  return { values, center, squares, offset }
}

/** @inline */
type Sample = number[] | { values: number[]; center: number; squares: number; offset?: number }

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
  constructor(x: Sample, y: Sample, alpha = 0.05) {
    const n = Array.isArray(x) ? x.length : x.values.length
    if (n !== (Array.isArray(y) ? y.length : y.values.length))
      throw new Error(
        tx(
          '两个变量的有效记录数须相同',
          'Both variables need the same number of valid observations',
        ),
      )
    if (n < 3)
      throw new Error(
        tx('相关检验至少需要三对完整记录', 'At least three complete pairs are required'),
      )
    this.alpha = alpha
    this.df = n - 2
    let r: number
    if (Array.isArray(x) && Array.isArray(y)) r = corr(x, y)
    else {
      const a = Array.isArray(x) ? pearsonSample(x) : x
      const b = Array.isArray(y) ? pearsonSample(y) : y
      const product = a.squares * b.squares
      r =
        product >= MIN_NORMAL &&
        Number.isFinite(product) &&
        a.squares >= MIN_NORMAL &&
        b.squares >= MIN_NORMAL &&
        a.offset != null &&
        b.offset != null
          ? centeredProduct(a.values, b.values, a.values[0], b.values[0], a.offset, b.offset) /
            Math.sqrt(product)
          : corr(a.values, b.values)
    }
    if (!Number.isFinite(r))
      throw new Error(
        tx('变量缺少变异，无法计算相关系数', 'Correlation requires variation in both variables'),
      )
    this.r = Math.min(1, Math.max(-1, r))
    this.r2 = this.r ** 2
    this.t = this.r * Math.sqrt(this.df / (1 - this.r2))
    this.p = t2p(this.t, this.df)
    // 三对观测可以计算相关系数及 t 检验，Fisher 区间则至少需要四对。
    if (n < 4) {
      this.ci = undefined
      return
    }
    const fisherZ = Math.atanh(this.r)
    const delta = -p2z(alpha / 2) / Math.sqrt(n - 3)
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
