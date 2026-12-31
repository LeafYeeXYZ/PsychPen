/**
 * Bonferroni pairwise comparison.
 *
 * Bonferroni 两两比较结果。
 */
export type BonferroniResult = {
  /**
   * Per-comparison threshold for a familywise α of 0.05.
   *
   * 将总体一类错误率控制在 0.05 时的单次检验阈值。
   */
  sig: number
  /**
   * First group or condition.
   *
   * 第一个组别或条件。
   */
  groupA: string | number
  /**
   * Second group or condition.
   *
   * 第二个组别或条件。
   */
  groupB: string | number
  /**
   * Mean of A minus mean of B.
   *
   * A 的均值减去 B 的均值。
   */
  diff: number
  /**
   * Absolute t statistic.
   *
   * t 统计量的绝对值。
   */
  t: number
  /**
   * Unadjusted two-sided p-value.
   *
   * 未校正的双侧 p 值。
   */
  p: number
}

/**
 * Scheffé pairwise comparison.
 *
 * Scheffé 两两比较结果。
 */
export type ScheffeResult = {
  /**
   * First group or condition.
   *
   * 第一个组别或条件。
   */
  groupA: string | number
  /**
   * Second group or condition.
   *
   * 第二个组别或条件。
   */
  groupB: string | number
  /**
   * Mean of A minus mean of B.
   *
   * A 的均值减去 B 的均值。
   */
  diff: number
  /**
   * Scheffé F statistic.
   *
   * Scheffé 检验的 F 统计量。
   */
  f: number
  /**
   * Scheffé-adjusted p-value.
   *
   * Scheffé 校正后的 p 值。
   */
  p: number
}

/**
 * Tukey pairwise comparison.
 *
 * Tukey 两两比较结果。
 */
export type TukeyResult = {
  /**
   * First group or condition.
   *
   * 第一个组别或条件。
   */
  groupA: string | number
  /**
   * Second group or condition.
   *
   * 第二个组别或条件。
   */
  groupB: string | number
  /**
   * Mean of A minus mean of B.
   *
   * A 的均值减去 B 的均值。
   */
  diff: number
  /**
   * Critical absolute mean difference at α = 0.05.
   *
   * α = 0.05 时均值差绝对值的临界值。
   */
  HSD: number
  /**
   * Studentized range statistic.
   *
   * 学生化极差统计量。
   */
  q: number
  /**
   * Tukey-adjusted p-value.
   *
   * Tukey 校正后的 p 值。
   */
  p: number
}
