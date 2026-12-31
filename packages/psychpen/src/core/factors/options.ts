/**
 * Return the default factor count for total ω with `p` items. Use one for up to four items, two for five and three for six or more.
 *
 * 根据题数 `p` 返回估计总 ω 时的默认因子数。四题及以下取一个，五题取两个，六题及以上取三个。
 */
export function defaultOmega(p: number) {
  return p >= 6 ? 3 : p === 5 ? 2 : 1
}

/**
 * List factor counts that give nonnegative model degrees of freedom for `p` items.
 *
 * 列出题数为 `p` 时模型自由度非负的因子数。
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
   * Zero-based indices of ordinal items in a mixed scale. Leave at least one continuous
   * item and set `ordinal` to false or omit it. Mixed pairs use polyserial correlations.
   *
   * 混合量表中有序题的列号，从 0 开始。至少保留一道连续题，`ordinal` 设为 false 或省略。
   * 连续题与有序题之间使用多系列相关。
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
