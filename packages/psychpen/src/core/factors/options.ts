/**
 * Return the default factor count for total ω. Use one for three or four items, two for five and three for six or more.
 *
 * 返回估计总 ω 时的默认因子数。三至四题取一个，五题取两个，六题及以上取三个。
 *
 * @param p - Number of items in the scale, at least three.
 *
 * 量表题数，至少三题。
 */
export function defaultOmega(p: number) {
  return p >= 6 ? 3 : p === 5 ? 2 : 1
}

/**
 * List factor counts that give nonnegative model degrees of freedom.
 *
 * 列出使模型自由度非负的因子数。
 *
 * @param p - Number of items included in the factor analysis.
 *
 * 纳入因素分析的题数。
 */
export function possibleFactors(p: number) {
  return Array.from({ length: p }, (_, i) => i + 1).filter((k) => (p - k) ** 2 >= p + k)
}

/**
 * Optional outputs for exploratory factor analysis.
 *
 * 探索性因素分析的可选输出。
 */
export interface FactorExtensions {
  /**
   * Simulate independent normal columns (default) or independently permute item
   * responses and refit all pairwise correlations for ordinal or mixed scales.
   * Permutation thresholds require at least 10 valid draws.
   *
   * 默认模拟相互独立的正态列。对有序题或混合题型，也可逐列独立置换作答，
   * 每次重新估计各题间的相关。计算置换阈值至少需要 10 次有效模拟。
   */
  parallel?: 'normal' | 'permutation'
  /**
   * Pattern for oblique target rotation. Give one row per item and one column per
   * factor. Use null for free cells and specify at least two factors explicitly.
   *
   * 斜交目标旋转的目标矩阵。每题一行，每因子一列。自由单元格填 null，
   * 并显式指定至少两个因子。
   */
  target?: (number | null)[][]
  /**
   * Reference pattern for Tucker congruence, with the same item order and factor count.
   *
   * 用于计算 Tucker 一致性系数的参考模式矩阵，题目顺序和因子数须与本次分析一致。
   */
  reference?: number[][]
  /**
   * Number of row resamples for aligned loading intervals and structure stability.
   * Use 10–10,000 or 0 (default) to skip resampling. Intervals are NaN for
   * improper original solutions or fewer than 90% successful draws.
   *
   * 对行重抽样，评估对齐后的载荷区间和结构稳定性。次数取 10 至 10000，
   * 设为 0（默认）时不做重抽样。原解不恰当或有效次数不足 90% 时，区间为 NaN。
   */
  bootstrap?: number
  /**
   * Confidence level for percentile intervals, strictly between 0 and 1. Defaults to 0.95.
   *
   * 百分位数区间的置信水平，大于 0 且小于 1，默认 0.95。
   */
  confidence?: number
  /**
   * Zero-based indices of ordinal items in a mixed scale. Leave at least one continuous
   * item and set `ordinal` to false or omit it. Mixed pairs use polyserial correlations.
   *
   * 混合量表中有序题的列号，从 0 开始。至少保留一道连续题，`ordinal` 设为 false 或省略。
   * 连续题与有序题之间使用多列相关。
   */
  ordinalItems?: number[]
  /**
   * Additional retention criteria. MAP minimizes mean squared partial correlations,
   * VSS compares simplified Varimax solutions, and EKC applies the empirical Kaiser criterion.
   * These do not change the automatic count from parallel analysis.
   *
   * 额外的因子数判据。MAP 最小化平均偏相关平方，VSS 比较简化的 Varimax 解，
   * EKC 使用经验 Kaiser 准则。各判据不改变平行分析自动选取的因子数。
   */
  retention?: ('map' | 'vss' | 'ekc')[]
  /**
   * Largest factor count to compare with VSS. Defaults to eight or the largest
   * count with nonnegative degrees of freedom, whichever is smaller.
   *
   * VSS 比较的因子数上限。默认为 8 与模型自由度非负的最大因子数中的较小值。
   */
  vssMax?: number
  /**
   * Estimate factor scores by regression or Bartlett's method. Continuous items use
   * sample z scores. Ordinal items use conditional means of latent normal responses
   * given each item's category, an approximation to joint response scoring.
   *
   * 用回归法或 Bartlett 法估计因子得分。连续题按样本标准差标准化。
   * 有序题用各题类别对应的潜在正态反应条件均值近似计分，不做联合反应估计。
   */
  scores?: 'regression' | 'bartlett'
  /**
   * Flag items whose second largest absolute pattern loading reaches this cutoff.
   * Use a number above 0 and at most 1. Defaults to 0.3.
   *
   * 第二大模式载荷的绝对值达到该阈值时标记为交叉载荷。
   * 阈值大于 0 且不超过 1，默认 0.3。
   */
  crossLoading?: number
}
