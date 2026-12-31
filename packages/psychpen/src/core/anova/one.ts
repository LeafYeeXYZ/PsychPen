import { tx } from '../../locale.ts'
import { centerGroups, checkSumOfSquares, isNegligibleSS } from '../center.ts'
import { f2p, t2p } from '../distribution/index.ts'
import { studentizedRange } from '../distribution/range.ts'
import type { BonferroniResult, ScheffeResult, TukeyResult } from './types.ts'

/**
 * One-way ANOVA for independent groups.
 *
 * 独立样本单因素方差分析。
 */
export class OneWayAnova {
  /**
   * Compare independent groups using the pooled within-group variance.
   *
   * 使用合并组内方差比较各独立组的均值。
   *
   * @param value - Outcome for each observation.
   *
   * 每条观测的因变量值。
   *
   * @param group - Group labels in observation order.
   *
   * 与观测一一对应的组别标签。
   *
   * @throws If lengths differ, fewer than two groups are present or within-group variation is negligible.
   *
   * 两列长度不等、少于两组或组内变异小到可忽略时抛出错误。
   */
  constructor(value: number[], group: (string | number)[]) {
    const n = value.length
    if (n !== group.length) {
      throw new Error('length of value and group should be equal')
    }
    this.groups = Array.from(new Set(group)).toSorted((a, b) => (a > b ? 1 : -1))
    const k = this.groups.length
    if (k < 2) {
      throw new Error('group should be more than 1')
    }
    this.n = n
    this.k = k
    this.dfT = n - 1
    this.dfB = k - 1
    this.dfW = this.dfT - this.dfB
    const buckets = new Map(this.groups.map((label) => [label, new Array<number>()]))
    for (let i = 0; i < n; i++) buckets.get(group[i])?.push(value[i])
    this.values = [...buckets.values()]
    this.groupsCount = this.values.map((sample) => sample.length)
    const centered = centerGroups(this.values)
    this.groupsMean = centered.means
    this.groupsSum = centered.sums
    this.#shiftedMeans = centered.shifted
    this.SSb = centered.between
    this.SSw = 0
    for (const [i, sample] of this.values.entries()) {
      for (const score of sample) this.SSw += (score - sample[0] - centered.local[i]) ** 2
    }
    this.SSt = this.SSb + this.SSw
    checkSumOfSquares(this.SSt, this.values)
    if (isNegligibleSS(this.SSw, this.SSt))
      throw new Error(
        tx(
          '组内误差均方为零或仅含舍入误差，无法进行单因素方差分析',
          'Within-group mean square is zero to working precision',
        ),
      )
    this.MSt = this.SSt / this.dfT
    this.MSw = this.SSw / this.dfW
    this.MSb = this.SSb / this.dfB
    this.f = this.MSb / this.MSw
    this.p = f2p(this.f, this.dfB, this.dfW)
    this.r2 = this.SSb / this.SSt
    this.cohenF = Math.sqrt(this.SSb / this.SSw)
    for (let i = 0; i < k - 1; i++) {
      for (let j = i + 1; j < k; j++) {
        const groupA = String(this.groups[i])
        const groupB = String(this.groups[j])
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const d = diff / Math.sqrt(this.MSw)
        this.cohenD.push({ groupA, groupB, diff, d })
      }
    }
  }
  /**
   * Total sample size.
   *
   * 总样本量。
   */
  n: number
  /**
   * Number of groups.
   *
   * 组数。
   */
  k: number
  /**
   * Cohen’s f, √(SSb / SSw).
   *
   * 效应量 Cohen’s f，等于 √(SSb / SSw)。
   */
  cohenF: number
  /**
   * Pairwise Cohen’s d, (mean A − mean B) / √MSw.
   *
   * 两两比较的 Cohen’s d，等于（A 组均值 − B 组均值）/ √MSw。
   */
  cohenD: {
    /**
     * First group label.
     *
     * 第一个组别的标签。
     */
    groupA: string
    /**
     * Second group label.
     *
     * 第二个组别的标签。
     */
    groupB: string
    /**
     * Mean of A minus mean of B.
     *
     * A 的均值减去 B 的均值。
     */
    diff: number
    /**
     * Mean difference divided by √MSw.
     *
     * 均值差除以 √MSw。
     */
    d: number
  }[] = []
  /**
   * Proportion of total variation explained by group (η²).
   *
   * 组别解释的总变异比例（η²）。
   */
  r2: number
  /**
   * Upper-tail p-value for the F test.
   *
   * F 检验的右尾 p 值。
   */
  p: number
  /**
   * F statistic (MSb / MSw).
   *
   * F 统计量（MSb / MSw）。
   */
  f: number
  /**
   * Between-group mean square.
   *
   * 组间均方。
   */
  MSb: number
  /**
   * Within-group mean square.
   *
   * 组内均方。
   */
  MSw: number
  /**
   * Total mean square.
   *
   * 总均方。
   */
  MSt: number
  /**
   * Within-group sum of squares.
   *
   * 组内平方和。
   */
  SSw: number
  /**
   * Between-group sum of squares.
   *
   * 组间平方和。
   */
  SSb: number
  /**
   * Total sum of squares.
   *
   * 总平方和。
   */
  SSt: number
  /**
   * Sample size per group.
   *
   * 各组样本量。
   */
  groupsCount: number[]
  /**
   * Sum per group.
   *
   * 各组观测值之和。
   */
  groupsSum: number[]
  /**
   * Mean per group.
   *
   * 各组均值。
   */
  groupsMean: number[]
  #shiftedMeans: number[]
  /**
   * Sorted labels that determine the order of group results.
   *
   * 排序后的组别标签，决定各组结果的顺序。
   */
  groups: (string | number)[]
  /**
   * Observations by group in input order within each group.
   *
   * 各组观测值，组内保留输入顺序。
   */
  values: number[][]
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
   * Scheffé comparisons of all pairs of group means.
   *
   * 各组均值的 Scheffé 两两比较。
   */
  scheffe(): ScheffeResult[] {
    const results: ScheffeResult[] = []
    for (let i = 0; i < this.groups.length - 1; i++) {
      for (let j = i + 1; j < this.groups.length; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const SSab = diff ** 2 / (1 / this.groupsCount[i] + 1 / this.groupsCount[j])
        const MSab = SSab / this.dfB
        const f = MSab / this.MSw
        const p = f2p(f, this.dfB, this.dfW)
        results.push({
          groupA: this.groups[i],
          groupB: this.groups[j],
          diff,
          f,
          p,
        })
      }
    }
    return results
  }
  /**
   * Compare each unadjusted p-value with the Bonferroni threshold `sig`.
   *
   * 将各组两两比较的未校正 p 值与 Bonferroni 校正后的阈值 `sig` 比较。
   */
  bonferroni(): BonferroniResult[] {
    const sig = 0.05 / ((this.groups.length * (this.groups.length - 1)) / 2)
    const results: BonferroniResult[] = []
    for (let i = 0; i < this.groups.length - 1; i++) {
      for (let j = i + 1; j < this.groups.length; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const se = Math.sqrt(this.MSw / this.groupsCount[i] + this.MSw / this.groupsCount[j])
        const t = Math.abs(diff) / se
        const p = t2p(t, this.dfW)
        results.push({
          groupA: this.groups[i],
          groupB: this.groups[j],
          diff,
          t,
          p,
          sig,
        })
      }
    }
    return results
  }
  /**
   * Tukey’s HSD for all group pairs, with the Tukey–Kramer adjustment for unequal sizes.
   *
   * 用 Tukey HSD 两两比较各组均值，样本量不等时采用 Tukey–Kramer 校正。
   */
  tukey(): TukeyResult[] {
    const results: TukeyResult[] = []
    const range = studentizedRange(this.k, this.dfW)
    const critical = range.critical95()
    for (let i = 0; i < this.groups.length - 1; i++) {
      for (let j = i + 1; j < this.groups.length; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const sem = Math.sqrt((this.MSw / 2) * (1 / this.groupsCount[i] + 1 / this.groupsCount[j]))
        const HSD = critical * sem
        const q = Math.abs(diff) / sem
        const p = range.p(q)
        results.push({
          groupA: this.groups[i],
          groupB: this.groups[j],
          diff,
          HSD,
          q,
          p,
        })
      }
    }
    return results
  }
}
