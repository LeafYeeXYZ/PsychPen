import { tx } from '../../locale.ts'
import { centralize, max, mean, median, min, ss, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { f2p } from '../distribution/index.ts'

/**
 * Levene's test for homogeneity of variances
 *
 * Levene 检验 (用于检验方差齐性)
 * @see https://en.wikipedia.org/wiki/Levene%27s_test
 */
export class LeveneTest {
  /**
	 * Levene's test for homogeneity of variances
	 *
	 * Levene 检验 (用于检验方差齐性)
	 * @param value dependent variable
	 * @param group independent variable
	 * @param center center method, default is 'mean'
	 * @returns Levene's test result
	 * @example
	 * ```typescript

	 * const value = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
	 * const group = ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'C', 'C']
	 * const levene = new LeveneTest(value, group)
	 * console.log(levene.p, levene.w)
	 * ```
	 * @throws {Error} length of value and group should be equal
	 * @see https://en.wikipedia.org/wiki/Levene%27s_test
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
      // 先在组内移原点并缩放。两个观测（或等频的两种取值）变为 0 和 1，
      // 即使原数据带有很大的偏移量，绝对离差也都恰为 0.5。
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
    // 组间比较必须恢复相同的量纲。统一除以最大极差，避免平方时溢出或下溢。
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
   * Raw values
   *
   * 原始数据
   */
  valuesR: number[][]
  /**
   * Centered values
   *
   * 中心化数据
   */
  valuesC: number[][]
  /**
   * Groups
   *
   * 分组
   */
  groups: (string | number)[]
  /**
   * Elements count of each group
   *
   * 每组的数量
   */
  groupsCount: number[] = []
  /**
   * Mean of each group (Raw values)
   *
   * 每组的均值 (原始数据)
   */
  groupsMeanR: number[] = []
  /**
   * Median of each group (Raw values)
   *
   * 每组的中位数 (原始数据)
   */
  groupsMedianR: number[] = []
  /**
   * Mean of each group (Centered values)
   *
   * 每组的均值 (中心化数据)
   */
  groupsMeanC: number[] = []
  /**
   * Median of each group (Centered values)
   *
   * 每组的中位数 (中心化数据)
   */
  groupsMedianC: number[] = []
  /**
   * Total degrees of freedom
   *
   * 总自由度
   */
  dfT: number
  /**
   * Between-group degrees of freedom
   *
   * 处理间自由度
   */
  dfB: number
  /**
   * Within-group degrees of freedom
   *
   * 处理内自由度
   */
  dfW: number
  /**
   * Center method (default is 'mean')
   *
   * 中心方法 (默认为 'mean')
   */
  center: 'mean' | 'median'
  /**
   * Levene's test statistic
   *
   * Levene 检验统计量
   */
  w: number
  /**
   * P-value
   *
   * P 值
   */
  p: number
}
