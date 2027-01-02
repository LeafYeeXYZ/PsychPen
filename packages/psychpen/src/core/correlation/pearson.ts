import { tx } from '../../locale.ts'
import { checkAlpha, columns } from '../../validation.ts'
import { corr } from '../base.ts'
import { p2z, t2p } from '../distribution/index.ts'
import { acceleratedGram } from '../matrix.ts'
import { centeredProduct, columnStats, MIN_NORMAL } from '../moments.ts'

/**
 * Cache column statistics for repeated Pearson correlations on the same complete cases.
 *
 * 缓存列统计量，供同一批完整观测的多次 Pearson 相关计算使用。
 *
 * @param values - Observations in paired row order. The cache retains this array, so leave its contents unchanged.
 *
 * 按配对顺序排列的观测值。缓存保留原数组的引用，使用期间请勿修改数组内容。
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

type Cached = Exclude<Sample, number[]>

function coefficient(a: Cached, b: Cached, cross?: number) {
  const product = a.squares * b.squares
  if (!(
    product >= MIN_NORMAL &&
    Number.isFinite(product) &&
    a.squares >= MIN_NORMAL &&
    b.squares >= MIN_NORMAL &&
    a.offset != null &&
    b.offset != null
  ))
    return corr(a.values, b.values)
  return (
    (cross ?? centeredProduct(a.values, b.values, a.values[0], b.values[0], a.offset, b.offset)) /
    Math.sqrt(product)
  )
}

export function inference(value: number, n: number, alpha: number) {
  if (!Number.isFinite(value))
    throw new Error(
      tx('变量缺少变异，无法计算相关系数', 'Correlation requires variation in both variables'),
    )
  const df = n - 2,
    r = Math.min(1, Math.max(-1, value)),
    r2 = r ** 2
  const t = r * Math.sqrt(df / (1 - r2)),
    p = t2p(t, df)
  let ci: [number, number] | undefined
  if (n >= 4) {
    const z = Math.atanh(r),
      delta = -p2z(alpha / 2) / Math.sqrt(n - 3)
    ci = [Math.tanh(z - delta), Math.tanh(z + delta)]
  }
  return { r, r2, t, p, df, ci }
}

/**
 * Two-sided test of zero Pearson correlation. Import `PearsonCorrTest` from `psychpen/correlation`.
 *
 * 检验总体 Pearson 相关系数是否为零（双侧）。从 `psychpen/correlation` 导入 `PearsonCorrTest`。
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
    const r =
      Array.isArray(x) && Array.isArray(y)
        ? corr(x, y)
        : coefficient(
            Array.isArray(x) ? pearsonSample(x) : x,
            Array.isArray(y) ? pearsonSample(y) : y,
          )
    const result = inference(r, n, alpha)
    this.alpha = alpha
    this.df = result.df
    this.r = result.r
    this.r2 = result.r2
    this.t = result.t
    this.p = result.p
    this.ci = result.ci
  }
  /**
   * Yield one test per pair of complete columns, with zero-based indices `i < j` in ascending order.
   *
   * 对完整数据逐列配对，按列索引 `i < j` 的升序依次返回检验结果。索引从 0 开始。
   *
   * @param data - Two or more nonconstant columns covering the same three or more observations in matching order.
   *
   * 至少两列有变异的数据，每列按相同行序提供至少三条完整观测。
   *
   * @param alpha - Significance level in (0, 1) for the Fisher intervals, default 0.05. Intervals require four or more observations.
   *
   * Fisher 置信区间的显著性水平，取值在 (0, 1) 内，默认为 0.05。至少四条观测时才给出区间。
   */
  static *pairs(data: number[][], alpha = 0.05) {
    const n = columns(data, 2, 3)
    checkAlpha(alpha)
    const samples = data.map(pearsonSample)
    const products = acceleratedGram(
      data,
      samples.map((s) => s.offset),
    )
    for (let i = 0; i < samples.length - 1; i++)
      for (let j = i + 1; j < samples.length; j++) {
        const r = coefficient(samples[i], samples[j], products?.[(j * (j + 1)) / 2 + i])
        yield { i, j, ...inference(r, n, alpha) }
      }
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
