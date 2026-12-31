import { tx } from '../../locale.ts'
import { scaleSummary } from './totals.ts'

/**
 * Cronbach’s alpha for internal consistency.
 *
 * 衡量内部一致性的 Cronbach’s α 系数。
 */
export class AlphaReliability {
  /**
   * Estimate raw α from item scores after reverse scoring.
   *
   * 用已完成反向计分的各题得分估计未标准化的 α 系数。
   *
   * @param items - One score column per item in matching participant order.
   *
   * 每题一列，各列被试顺序一致。
   *
   * @param group - Optional labels for separate estimates by group.
   *
   * 可选的分组标签，用于分组估计信度。
   *
   * @throws If fewer than two items are supplied or column lengths differ.
   *
   * 题目不足两道或各列长度不同时抛出错误。
   *
   * @throws If a group has fewer than two participants or constant total scores.
   *
   * 任一组被试不足两人或总分无变异时抛出错误。
   */
  constructor(items: number[][], group?: (number | string)[]) {
    const k = items.length
    if (k < 2) {
      throw new RangeError(tx('至少需要两道题', 'At least two items are required'))
    }
    const n = items[0].length
    if (items.some((item) => item.length !== n) || (group && n !== group.length)) {
      throw new RangeError(
        tx('题目和分组的样本量须相同', 'Items and groups must have the same length'),
      )
    }
    if (n < 2)
      throw new RangeError(
        tx('每组至少需要两个有效样本', 'Each group needs at least two valid cases'),
      )
    if (group) this.group = Array.from(new Set(group)).toSorted((a, b) => Number(a) - Number(b))
    for (const g of this.group) {
      const samples = group ? items.map((item) => item.filter((_, i) => group[i] === g)) : items
      if (samples[0].length < 2)
        throw new Error(tx('每组至少需要两个有效样本', 'Each group needs at least two valid cases'))
      const { vt, sv } = scaleSummary(samples)
      if (!vt)
        throw new Error(
          tx('题目总分没有变异，无法计算信度', 'Reliability requires variation in total scores'),
        )
      this.alpha.push((k / (k - 1)) * (1 - sv / vt))
    }
  }
  /**
   * Group labels in result order, or `['-']` if ungrouped.
   *
   * 依结果顺序列出的组别，未分组时为 `['-']`。
   */
  group: (number | string)[] = ['-']
  /**
   * Cronbach’s alpha by group.
   *
   * 各组的 Cronbach’s α 系数。
   */
  alpha: number[] = []
}
