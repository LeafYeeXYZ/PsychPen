/**
 * Flag unusual values and multivariate observations without removing rows.
 *
 * 标记单变量和多变量异常值，保留全部记录。
 *
 * @module outliers
 */

import { median, quantile, sortedCopy } from './core/base.ts'
import { ResidualError, unitResidual } from './core/correlation/partial.ts'
import { c2p, p2c } from './core/distribution/c.ts'
import { columnStats, squareUnit } from './core/moments.ts'
import { tx } from './locale.ts'
import { checkAlpha, choice, invalidValue } from './validation.ts'

/**
 * Sample Z, interquartile fences, modified Z or squared Mahalanobis distance.
 *
 * 样本 Z 分数、四分位距围栏、修正 Z 分数或马氏距离平方。
 */
export type OutlierMethod = 'z' | 'iqr' | 'mad' | 'mahalanobis'

/**
 * Only values strictly beyond the chosen cutoffs are flagged.
 *
 * 仅标记严格超出所选阈值的观测。
 */
export interface OutlierOptions {
  /**
   * Distinct checks to apply. Defaults to all applicable checks. Mahalanobis distance requires two or more columns.
   *
   * 选用的检查方法，不可重复。默认执行全部适用的检查。马氏距离至少需要两列。
   */
  methods?: readonly OutlierMethod[]
  /**
   * Positive absolute sample Z cutoff, default 3.
   *
   * 样本 Z 分数绝对值的正阈值，默认 3。
   */
  z?: number
  /**
   * Positive multiple of the IQR below Q1 and above Q3, default 1.5.
   *
   * 从第一、第三四分位数分别向外延伸的四分位距倍数，须为正数，默认 1.5。
   */
  iqr?: number
  /**
   * Positive absolute modified Z cutoff, default 3.5.
   *
   * 修正 Z 分数绝对值的正阈值，默认 3.5。
   */
  mad?: number
  /**
   * Per-row upper-tail probability for the chi-square reference, between 0 and 1 exclusive. Defaults to 0.001.
   *
   * 每行的卡方参考分布右尾概率，须大于 0 且小于 1，默认 0.001。
   */
  alpha?: number
}

/**
 * Scores and flags for one variable.
 *
 * 单个变量的分数与标记。
 */
export interface OutlierScores {
  /**
   * Signed scores in input order, with NaN for missing observations.
   *
   * 按输入顺序排列的带符号分数，缺失处为 NaN。
   */
  scores: number[]
  /**
   * Zero-based row indices beyond the absolute cutoff.
   *
   * 绝对值超出阈值的行索引，从 0 开始。
   */
  flagged: number[]
}

/**
 * Per-column checks and joint distances. All row indices start at zero.
 *
 * 逐列检查和联合距离，行索引均从 0 开始。
 */
export interface OutlierResult {
  /**
   * Sorted union of flagged row indices across all selected checks.
   *
   * 所选检查标记的行索引，去重后按升序排列。
   */
  flagged: number[]
  /**
   * One entry per input column. Unselected or undefined checks are omitted.
   *
   * 各列按输入顺序排列，省略未选或无定义的检查。
   */
  columns: {
    /**
     * Number of observed values in this column.
     *
     * 该列的有效值个数。
     */
    n: number
    /**
     * Standardized scores using the sample standard deviation.
     *
     * 使用样本标准差计算的标准分数。
     */
    z?: OutlierScores
    /**
     * Median-centered scores scaled by the unadjusted MAD and the standard normal 75th percentile.
     *
     * 按中位数中心化后除以原始 MAD，再乘标准正态分布第 75 百分位数的分数。
     */
    mad?: OutlierScores
    /**
     * Fences from linearly interpolated quartiles, including coincident fences when the IQR is zero.
     *
     * 由线性插值得到的四分位数确定的围栏。四分位距为零时上下界重合。
     */
    iqr?: {
      /**
       * Lower fence.
       *
       * 下界。
       */
      lower: number
      /**
       * Upper fence.
       *
       * 上界。
       */
      upper: number
      /**
       * Row indices outside the fences.
       *
       * 超出围栏的行索引。
       */
      flagged: number[]
    }
  }[]
  /**
   * Joint screening when selected with at least two columns.
   *
   * 选择马氏距离且至少有两列时的联合筛查结果。
   */
  mahalanobis?: {
    /**
     * Number of complete rows.
     *
     * 完整记录数。
     */
    n: number
    /**
     * Degrees of freedom, equal to the number of columns.
     *
     * 自由度，等于列数。
     */
    df: number
    /**
     * Upper chi-square cutoff for squared distance.
     *
     * 距离平方的卡方右尾临界值。
     */
    critical: number
    /**
     * Reason no distances are available. A constant column also produces a singular covariance matrix.
     *
     * 无法计算距离的原因。常数列也会导致协方差矩阵奇异。
     */
    issue?: 'insufficient' | 'singular'
    /**
     * Squared distances in input order, with NaN for incomplete rows or an unavailable fit.
     *
     * 按输入顺序排列的距离平方，缺失行或无法估计时为 NaN。
     */
    squared: number[]
    /**
     * Approximate chi-square upper-tail probabilities in row order, with NaN for unavailable distances.
     *
     * 各行近似卡方右尾概率，缺少距离时为 NaN。
     */
    p: number[]
    /**
     * Row indices with squared distance above the cutoff.
     *
     * 距离平方超过临界值的行索引。
     */
    flagged: number[]
  }
}

type Column = readonly (number | undefined | null)[]
type Joint = NonNullable<OutlierResult['mahalanobis']>

function joint(data: readonly Column[], alpha: number): Joint {
  const total = data[0].length
  const indices: number[] = []
  for (let i = 0; i < total; i++) if (data.every((column) => column[i] != null)) indices.push(i)
  const df = data.length
  const n = indices.length
  const result: Joint = {
    n,
    df,
    critical: p2c(alpha, df),
    squared: Array<number>(total).fill(NaN),
    p: Array<number>(total).fill(NaN),
    flagged: [],
  }
  if (n <= df) return { ...result, issue: 'insufficient' }

  // For a centered matrix X = QR, D² is (n − 1) times each squared row norm of Q.
  // This avoids forming or inverting a potentially ill-conditioned covariance matrix.
  const basis: Float64Array[] = []
  const norms = new Float64Array(n)
  for (const column of data) {
    const q = Float64Array.from(indices, (i) => column[i] ?? NaN)
    try {
      unitResidual(q, basis, true)
    } catch (error) {
      if (error instanceof ResidualError) return { ...result, issue: 'singular' }
      throw error
    }
    basis.push(q)
    for (let k = 0; k < n; k++) norms[k] += q[k] * q[k]
  }
  for (const [k, i] of indices.entries()) {
    const distance = norms[k] * (n - 1)
    result.squared[i] = distance
    result.p[i] = c2p(distance, df)
    if (distance > result.critical) result.flagged.push(i)
  }
  return result
}

function signed(column: Column, score: (x: number) => number, cutoff: number): OutlierScores {
  const flagged: number[] = []
  const scores = Array.from(column, (x, i) => {
    if (x == null) return NaN
    const value = score(x)
    if (Math.abs(value) > cutoff) flagged.push(i)
    return value
  })
  return { scores, flagged }
}

const all = ['z', 'iqr', 'mad', 'mahalanobis'] as const

/**
 * Flag outlying observations without changing the data. Univariate checks use each column's
 * observed values and require at least two observations. Zero SD or MAD disables its score.
 * Joint screening uses complete rows and their sample covariance. The chi-square reference
 * is approximate and does not adjust for checking multiple rows.
 *
 * 标记异常观测并保留原始数据。单变量检查逐列使用有效值，每列至少需要两个观测。
 * 标准差或 MAD 为零时，对应分数无定义。联合筛查使用完整记录及其样本协方差。
 * 卡方参考分布为近似值，未对多行筛查作校正。
 *
 * @param data - Nonempty, equal-length numeric columns. Use null or undefined for missing values.
 *
 * 等长的非空数值列，缺失值用 null 或 undefined 表示。
 *
 * @param options - Checks and cutoffs. With a single column, omit Mahalanobis distance or include a univariate check.
 *
 * 检查方法及阈值。仅有一列时应至少选择一种单变量检查，此时跳过马氏距离。
 *
 * @returns Scores, fences, squared distances and flagged row indices in the original data.
 *
 * 返回分数、围栏、距离平方及标记行在原数据中的索引。
 *
 * @throws If columns are empty, unequal in length or contain nonfinite numbers, or if options are invalid.
 *
 * 若列为空、长度不等、含非有限数，或选项无效，则抛出异常。
 */
export function outliers(
  data: readonly (readonly (number | undefined | null)[])[],
  { methods = all, z = 3, iqr = 1.5, mad = 3.5, alpha = 0.001 }: OutlierOptions = {},
): OutlierResult {
  const total = data[0]?.length
  if (!total || data.some((column) => column.length !== total))
    throw new RangeError(tx('请提供等长的非空数据列', 'Provide nonempty columns of equal length.'))
  if (!Array.isArray(methods) || !methods.length || new Set(methods).size !== methods.length)
    throw new RangeError(tx('请选择不重复的检查方法', 'Choose one or more distinct checks.'))
  for (const method of methods) choice(method, all)
  if (methods.length === 1 && methods[0] === 'mahalanobis' && data.length === 1)
    throw new RangeError(
      tx('马氏距离至少需要两列', 'Mahalanobis distance requires at least two columns.'),
    )
  if (![z, iqr, mad].every((v) => Number.isFinite(v) && v > 0))
    throw new RangeError(tx('单变量检查阈值须为正数', 'Univariate cutoffs must be positive.'))
  checkAlpha(alpha)
  const flagged = new Uint8Array(total)
  const columns = data.map((column) => {
    const values: number[] = []
    for (const v of column) {
      if (v == null) continue
      if (!Number.isFinite(v)) invalidValue()
      values.push(v)
    }
    const result: OutlierResult['columns'][number] = { n: values.length }
    if (values.length < 2) return result
    const unit = squareUnit([values])
    if (methods.includes('z')) {
      const scaled = values.map((v) => v / unit)
      const { std, offset } = columnStats(scaled)
      if (std > 0) result.z = signed(column, (x) => (x / unit - scaled[0] - offset) / std, z)
    }
    if (methods.includes('mad') || methods.includes('iqr')) {
      const sorted = sortedCopy(values)
      // Center near the median before interpolation so a large location shift preserves half steps.
      const origin = sorted[sorted.length >> 1] / unit
      const shift = (x: number) => x / unit - origin
      const centered = sorted.map(shift)
      if (methods.includes('mad')) {
        const center = median(centered, true)
        const scale = median(centered.map((v) => Math.abs(v - center)))
        if (scale > 0)
          result.mad = signed(
            column,
            (x) => (0.6744897501960817 * (shift(x) - center)) / scale,
            mad,
          )
      }
      if (methods.includes('iqr')) {
        const q1 = quantile(centered, 0.25, true)
        const q3 = quantile(centered, 0.75, true)
        const extra = iqr * (q3 - q1)
        const lower = q1 - extra
        const upper = q3 + extra
        const outside: number[] = []
        column.forEach((x, i) => {
          if (x != null && (shift(x) < lower || shift(x) > upper)) outside.push(i)
        })
        result.iqr = {
          lower: (lower + origin) * unit,
          upper: (upper + origin) * unit,
          flagged: outside,
        }
      }
    }
    for (const check of [result.z, result.mad, result.iqr])
      if (check) for (const i of check.flagged) flagged[i] = 1
    return result
  })
  const result: OutlierResult = { columns, flagged: [] }
  if (methods.includes('mahalanobis') && data.length > 1) {
    result.mahalanobis = joint(data, alpha)
    for (const i of result.mahalanobis.flagged) flagged[i] = 1
  }
  for (let i = 0; i < total; i++) if (flagged[i]) result.flagged.push(i)
  return result
}
