import { tx } from '../../locale.ts'
import { checkSumOfSquares, isNegligibleSS, pairedSums } from '../center.ts'
import { f2p, t2p } from '../distribution/index.ts'
import { studentizedRange } from '../distribution/range.ts'
import type { BonferroniResult, ScheffeResult, TukeyResult } from './types.ts'

/**
 * One-way repeated-measures ANOVA.
 *
 * 单因素重复测量方差分析。
 */
export class PeerAnova {
  /**
   * Compare condition means while accounting for differences between participants.
   *
   * 控制被试间差异后比较各条件的均值。
   *
   * @param values - One array per condition, with participants in the same order.
   *
   * 每个条件对应一个数组，各数组中的被试顺序须一致。
   *
   * @param group - Condition labels in array order.
   *
   * 与数组一一对应的条件标签。
   *
   * @throws If there are fewer than two conditions, lengths differ or residual variation is negligible.
   *
   * 少于两个条件、数组长度不等或残差变异小到可忽略时抛出错误。
   */
  constructor(values: number[][], group?: string[]) {
    const k = values.length
    if (k < 2) {
      throw new Error('group should be more than 1')
    }
    const n = values[0].length
    if (values.some((v) => v.length !== n)) {
      throw new Error('length of values should be equal')
    }
    this.k = k
    this.n = n
    this.values = values
    this.groups = values.map((_, i) => group?.[i] ?? `Group ${i + 1}`)
    const centered = pairedSums(values)
    this.groupsMean = centered.means
    this.groupsSum = centered.sums
    this.#shiftedMeans = centered.shifted
    this.dfT = n * k - 1
    this.dfB = k - 1
    this.dfW = this.dfT - this.dfB
    this.SSb = centered.between
    this.SSsubj = centered.subjects
    this.SSerror = centered.error
    this.SSw = this.SSsubj + this.SSerror
    this.SSt = this.SSb + this.SSw
    checkSumOfSquares(this.SSt, values)
    if (isNegligibleSS(this.SSerror, this.SSt))
      throw new Error(
        tx(
          '误差均方为零或仅含舍入误差，无法进行重复测量方差分析',
          'Error mean square is zero to working precision',
        ),
      )
    this.dfSubj = n - 1
    this.dfError = this.dfW - this.dfSubj
    this.MSt = this.SSt / this.dfT
    this.MSb = this.SSb / this.dfB
    this.MSw = this.SSw / this.dfW
    this.MSsubj = this.SSsubj / this.dfSubj
    this.MSerror = this.SSerror / this.dfError
    this.f = this.MSb / this.MSerror
    this.p = f2p(this.f, this.dfB, this.dfError)
    this.r2 = this.SSb / this.SSt
    this.r2adj = this.SSb / (this.SSb + this.SSerror)
    this.cohenF = Math.sqrt(this.SSb / this.SSerror)
    for (let i = 0; i < k - 1; i++) {
      for (let j = i + 1; j < k; j++) {
        const groupA = this.groups[i]
        const groupB = this.groups[j]
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const d = diff / Math.sqrt(this.MSerror)
        this.cohenD.push({ groupA, groupB, diff, d })
      }
    }
  }
  /**
   * Condition η² (SSb / SSt).
   *
   * 条件效应的 η²（SSb / SSt）。
   */
  r2: number
  /**
   * Partial η² for condition, SSb / (SSb + SSerror).
   *
   * 条件效应的偏 η²，等于 SSb / (SSb + SSerror)。
   */
  r2adj: number
  /**
   * Cohen’s f, √(SSb / SSerror).
   *
   * 效应量 Cohen’s f，等于 √(SSb / SSerror)。
   */
  cohenF: number
  /**
   * Pairwise Cohen’s d, (mean A − mean B) / √MSerror.
   *
   * 两两比较的 Cohen’s d，等于（条件 A 均值 − 条件 B 均值）/ √MSerror。
   */
  cohenD: {
    /**
     * First condition label.
     *
     * 第一个条件的标签。
     */
    groupA: string
    /**
     * Second condition label.
     *
     * 第二个条件的标签。
     */
    groupB: string
    /**
     * Mean of A minus mean of B.
     *
     * A 的均值减去 B 的均值。
     */
    diff: number
    /**
     * Mean difference divided by √MSerror.
     *
     * 均值差除以 √MSerror。
     */
    d: number
  }[] = []
  /**
   * F statistic (MSb / MSerror).
   *
   * F 统计量（MSb / MSerror）。
   */
  f: number
  /**
   * F-test p-value without sphericity correction.
   *
   * 未做球形性校正的 F 检验 p 值。
   */
  p: number
  /**
   * Between-subjects mean square.
   *
   * 被试间均方。
   */
  MSsubj: number
  /**
   * Error mean square.
   *
   * 误差均方。
   */
  MSerror: number
  /**
   * Between-subjects sum of squares.
   *
   * 被试间平方和。
   */
  SSsubj: number
  /**
   * Error sum of squares.
   *
   * 误差平方和。
   */
  SSerror: number
  /**
   * Between-subjects degrees of freedom.
   *
   * 被试间自由度。
   */
  dfSubj: number
  /**
   * Error degrees of freedom.
   *
   * 误差自由度。
   */
  dfError: number
  /**
   * Condition labels in input order.
   *
   * 按输入顺序排列的条件标签。
   */
  groups: string[]
  /**
   * Observations by condition, aligned by participant.
   *
   * 各条件下按被试对齐的观测值。
   */
  values: number[][]
  /**
   * Number of participants.
   *
   * 被试人数。
   */
  n: number
  /**
   * Number of conditions.
   *
   * 条件数。
   */
  k: number
  /**
   * Sum per condition.
   *
   * 各条件下观测值之和。
   */
  groupsSum: number[]
  /**
   * Mean per condition.
   *
   * 各条件均值。
   */
  groupsMean: number[]
  #shiftedMeans: number[]
  /**
   * Total degrees of freedom.
   *
   * 总自由度。
   */
  dfT: number
  /**
   * Condition degrees of freedom.
   *
   * 条件效应自由度。
   */
  dfB: number
  /**
   * Within-condition degrees of freedom.
   *
   * 条件内自由度。
   */
  dfW: number
  /**
   * Within-condition sum of squares (subjects and error).
   *
   * 条件内平方和（被试间平方和与误差平方和之和）。
   */
  SSw: number
  /**
   * Condition sum of squares.
   *
   * 条件效应平方和。
   */
  SSb: number
  /**
   * Total sum of squares.
   *
   * 总平方和。
   */
  SSt: number
  /**
   * Condition mean square.
   *
   * 条件效应均方。
   */
  MSb: number
  /**
   * Within-condition mean square.
   *
   * 条件内均方。
   */
  MSw: number
  /**
   * Total mean square.
   *
   * 总均方。
   */
  MSt: number
  /**
   * Scheffé comparisons of all condition pairs using the error mean square.
   *
   * 用误差均方对各条件均值进行 Scheffé 两两比较。
   */
  scheffe(): ScheffeResult[] {
    const k = this.k
    const n = this.n
    const results: ScheffeResult[] = []
    for (let i = 0; i < k - 1; i++) {
      for (let j = i + 1; j < k; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const SSab = (n * diff ** 2) / 2
        const MSab = SSab / this.dfB
        const f = MSab / this.MSerror
        const p = f2p(f, this.dfB, this.dfError)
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
   * Pairwise t tests use the error mean square. Compare raw p-values with the Bonferroni threshold `sig`.
   *
   * 用误差均方对各条件进行两两 t 检验，将未校正的 p 值与 Bonferroni 校正后的阈值 `sig` 比较。
   */
  bonferroni(): BonferroniResult[] {
    const k = this.k
    const n = this.n
    const sig = 0.05 / ((k * (k - 1)) / 2)
    const results: BonferroniResult[] = []
    for (let i = 0; i < k - 1; i++) {
      for (let j = i + 1; j < k; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
        const se = Math.sqrt((2 * this.MSerror) / n)
        const t = Math.abs(diff) / se
        const p = t2p(t, this.dfError)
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
   * Tukey’s HSD for all condition pairs using the error mean square.
   *
   * 用误差均方对各条件均值进行 Tukey HSD 两两比较。
   */
  tukey(): TukeyResult[] {
    const k = this.k
    const n = this.n
    const results: TukeyResult[] = []
    const sem = Math.sqrt(this.MSerror / n)
    const range = studentizedRange(k, this.dfError)
    const HSD = range.critical95() * sem
    for (let i = 0; i < k - 1; i++) {
      for (let j = i + 1; j < k; j++) {
        const diff = this.#shiftedMeans[i] - this.#shiftedMeans[j]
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
