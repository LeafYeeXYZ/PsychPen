import { tx } from '../../locale.ts'
import { centralize, max, mean, median, min, ss, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { f2p } from '../distribution/index.ts'

/**
 * Levene’s test for equal variances across at least two groups with at least two observations each.
 *
 * Levene 方差齐性检验。至少需要两组，每组至少两个观测值。
 *
 * @see https://en.wikipedia.org/wiki/Levene%27s_test
 */
export class LeveneTest {
  /**
   * Compare the group means of absolute deviations from each group’s center.
   *
   * 比较各组观测值相对组内中心的绝对离差均值。
   *
   * @param value - Finite observations.
   *
   * 有限观测值。
   *
   * @param group - One group label per observation.
   *
   * 与观测值一一对应的组别标签。
   *
   * @param center - Group mean (default) or median for absolute deviations.
   *
   * 计算绝对离差时使用的组内均值（默认）或中位数。
   *
   * @throws If absolute deviations have no within-group variation across all groups.
   *
   * 所有组的绝对离差均无组内变异时抛出异常。
   */
  constructor(value: number[], group: (string | number)[], center: 'mean' | 'median' = 'mean') {
    const n = value.length
    if (n !== group.length)
      throw new Error(
        tx('数据和分组标签的数量不一致', 'The number of values and group labels must match'),
      )
    const samples = new Map<string | number, number[]>()
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(value[i]))
        throw new Error(tx('数据包含非有限数值', 'Data contain nonfinite values'))
      const sample = samples.get(group[i])
      if (sample) sample.push(value[i])
      else samples.set(group[i], [value[i]])
    }
    this.groups = Array.from(samples.keys()).toSorted((a, b) => (a > b ? 1 : -1))
    const k = this.groups.length
    if (k < 2)
      throw new Error(
        tx(
          'Levene 检验至少需要两个变量或两个有效组别',
          'Levene’s test needs at least two variables or two groups',
        ),
      )
    this.center = center
    this.dfT = n - 1
    this.dfB = k - 1
    this.dfW = this.dfT - this.dfB
    this.valuesR = this.groups.map((key) => samples.get(key) ?? [])
    this.valuesC = []
    const ranges: number[] = []
    const errors: number[] = []
    for (const raw of this.valuesR) {
      if (raw.length < 2)
        throw new Error(
          tx(
            '每组至少需要两条有效的数值记录',
            'Each group needs at least two valid numeric observations',
          ),
        )
      // Local scaling maps two equally frequent values to 0 and 1, preserving exact
      // absolute deviations of 0.5 even with a large common offset.
      const origin = min(raw)
      const range = max(raw) - origin
      if (!Number.isFinite(range))
        throw new Error(
          tx('组内极差超出可计算范围', 'The within-group range exceeds numeric limits'),
        )
      const local = raw.map((v) => (range ? (v - origin) / range : 0))
      const avg = mean(local)
      const mid = median(local)
      const distances = centralize(local, center, true, center === 'mean' ? avg : mid)
      const distanceMean = mean(distances)
      const error = ss(distances, distanceMean)
      ranges.push(range)
      errors.push(isNegligibleSS(error, ss(distances, 0)) ? 0 : error)
      this.groupsCount.push(raw.length)
      this.groupsMeanR.push(origin + avg * range)
      this.groupsMedianR.push(origin + mid * range)
      this.valuesC.push(distances.map((v) => v * range))
      this.groupsMeanC.push(distanceMean * range)
      this.groupsMedianC.push(median(distances) * range)
    }
    // Restore a common scale across groups while limiting overflow and underflow when squaring.
    const scale = max(ranges) || 1
    const within = sum(errors.map((error, i) => error * (ranges[i] / scale) ** 2))
    if (!(within > 0))
      throw new Error(
        tx(
          '各组内的绝对离差缺少变异，无法计算 Levene 检验',
          'Levene’s test requires variation in absolute deviations within groups',
        ),
      )
    const means = this.groupsMeanC.map((v) => v / scale)
    const grand = sum(means.map((v, i) => v * this.groupsCount[i])) / n
    const between = sum(means.map((v, i) => this.groupsCount[i] * (v - grand) ** 2))
    this.w = (this.dfW / this.dfB) * (between / within)
    if (!Number.isFinite(this.w))
      throw new Error(
        tx('Levene 检验统计量超出可计算范围', 'Levene’s statistic exceeds numeric limits'),
      )
    this.p = f2p(this.w, this.dfB, this.dfW)
  }
  /**
   * Raw observations by group.
   *
   * 各组原始观测值。
   */
  valuesR: number[][]
  /**
   * Absolute deviations from each group’s center.
   *
   * 各组观测值相对组内中心的绝对离差。
   */
  valuesC: number[][]
  /**
   * Group labels in the order used by all group summaries.
   *
   * 组别标签，顺序与各组统计量一致。
   */
  groups: (string | number)[]
  /**
   * Sample size per group.
   *
   * 各组样本量。
   */
  groupsCount: number[] = []
  /**
   * Mean of each group’s observations.
   *
   * 各组观测值的均值。
   */
  groupsMeanR: number[] = []
  /**
   * Median of each group’s observations.
   *
   * 各组观测值的中位数。
   */
  groupsMedianR: number[] = []
  /**
   * Mean absolute deviation per group.
   *
   * 各组绝对离差的均值。
   */
  groupsMeanC: number[] = []
  /**
   * Median absolute deviation per group.
   *
   * 各组绝对离差的中位数。
   */
  groupsMedianC: number[] = []
  /**
   * Total degrees of freedom.
   *
   * 总自由度。
   */
  dfT: number
  /**
   * Between-group degrees of freedom.
   *
   * 组间自由度。
   */
  dfB: number
  /**
   * Within-group degrees of freedom.
   *
   * 组内自由度。
   */
  dfW: number
  /**
   * Measure of center used for each group.
   *
   * 计算各组离差所用的中心统计量。
   */
  center: 'mean' | 'median'
  /**
   * Levene’s W statistic.
   *
   * Levene 检验的 W 统计量。
   */
  w: number
  /**
   * Upper-tail F probability for W.
   *
   * W 对应的 F 分布右尾概率。
   */
  p: number
}
