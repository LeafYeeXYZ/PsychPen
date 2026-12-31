import { tx } from '../../locale.ts'
import { corr } from '../base.ts'
import { p2z, t2p } from '../distribution/index.ts'
import { centeredProduct, columnStats, MIN_NORMAL } from '../moments.ts'

/**
 * Cache column statistics for correlations on the same complete cases in the same order.
 *
 * 仅当各列使用相同的完整观测且顺序一致时，才可复用列统计量。
 */
export function pearsonSample(values: number[]) {
  const { mean: center, squares, offset } = columnStats(values)
  return { values, center, squares, offset }
}

/**
 * Raw observations or column statistics cached by `pearsonSample`.
 *
 * 原始观测值或 `pearsonSample` 缓存的列统计量。
 *
 * @inline
 */
type Sample =
  | number[]
  | {
      /**
       * Original observations in matching row order.
       *
       * 按配对顺序排列的原始观测值。
       */
      values: number[]
      /**
       * Arithmetic mean of the column.
       *
       * 该列的算术平均值。
       */
      center: number
      /**
       * Sum of squared deviations from the column mean.
       *
       * 该列观测值相对均值的离差平方和。
       */
      squares: number
      /**
       * Mean of the differences from the first observation.
       *
       * 各观测值减去首个观测值后所得差值的均值。
       */
      offset?: number
    }

/**
 * Two-sided test of zero Pearson correlation.
 *
 * 检验总体 Pearson 相关系数是否为零（双侧）。
 */
export class PearsonCorrTest {
  /**
   * Test for zero correlation and estimate a Fisher interval for four or more pairs.
   *
   * 检验总体相关系数是否为零，有四对及以上观测时估计 Fisher 置信区间。
   *
   * @param x - First variable or its cached sample.
   *
   * 第一个变量或其缓存样本。
   *
   * @param y - Second variable in the same row order, raw or cached.
   *
   * 行序一致的第二个变量或其缓存样本。
   *
   * @param alpha - Significance level for the interval only.
   *
   * 显著性水平，仅用于计算置信区间。
   *
   * @throws If lengths differ, fewer than three pairs remain, or either variable is constant.
   *
   * 两列长度不同、完整观测不足三对或任一变量为常量时抛出错误。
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
    if (n < 4) {
      this.ci = undefined
      return
    }
    const fisherZ = Math.atanh(this.r)
    const delta = -p2z(alpha / 2) / Math.sqrt(n - 3)
    this.ci = [Math.tanh(fisherZ - delta), Math.tanh(fisherZ + delta)]
  }
  /**
   * Pearson correlation coefficient.
   *
   * Pearson 相关系数。
   */
  r: number
  /**
   * t statistic for zero correlation.
   *
   * 零相关检验的 t 统计量。
   */
  t: number
  /**
   * Two-sided p-value.
   *
   * 双侧 p 值。
   */
  p: number
  /**
   * Fisher confidence interval for the correlation, undefined for three pairs.
   *
   * 基于 Fisher 变换的相关系数置信区间。仅有三对观测时为 `undefined`。
   */
  ci: [number, number] | undefined
  /**
   * Significance level for the interval.
   *
   * 计算置信区间所用的显著性水平。
   */
  alpha: number
  /**
   * Degrees of freedom (n − 2).
   *
   * 自由度（n − 2）。
   */
  df: number
  /**
   * Squared Pearson correlation.
   *
   * Pearson 相关系数的平方。
   */
  r2: number
}
