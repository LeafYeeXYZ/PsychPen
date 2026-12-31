import { tx } from '../../locale.ts'
import { corr } from '../base.ts'

export function pairedCorrelation(a: number[], b: number[]) {
  if (a.length < 2)
    throw new Error(tx('每组至少需要两对完整记录', 'Each group needs at least two complete pairs'))
  if (a.every((v) => v === a[0]) || b.every((v) => v === b[0]))
    throw new Error(
      tx('变量缺少变异，无法计算信度', 'Reliability requires variation in the variables'),
    )
  const value = corr(a, b)
  if (!Number.isFinite(value))
    throw new Error(tx('无法计算有效的相关系数', 'No valid correlation estimate'))
  return Math.max(-1, Math.min(1, value))
}

/**
 * Test–retest or alternate-forms reliability.
 *
 * 重测信度或复本信度。
 */
export class CorrReliability {
  /**
   * Estimate reliability from the Pearson correlation between paired scores.
   *
   * 用两列配对得分的 Pearson 相关系数估计信度。
   *
   * @param x1 - Scores on the first occasion or form.
   *
   * 首次测量或第一份测验的得分。
   *
   * @param x2 - Paired scores on the second occasion or form.
   *
   * 配对的第二次测量或第二份测验的得分。
   *
   * @param group - Optional labels for separate estimates by group.
   *
   * 可选的分组标签，用于分组估计信度。
   *
   * @throws If lengths differ or a group lacks two pairs or variation in either score.
   *
   * 各列长度不同、任一组不足两对观测或任一列组内无变异时抛出错误。
   */
  constructor(x1: number[], x2: number[], group?: (number | string)[]) {
    if (x1.length !== x2.length || (group && x1.length !== group.length)) {
      throw new Error('x1, x2 and group must have the same length')
    }
    if (group) {
      if (!group.length) throw new Error(tx('没有有效的分组记录', 'No valid grouped observations'))
      this.group = Array.from(new Set(group)).toSorted((a, b) => Number(a) - Number(b))
      for (const g of this.group) {
        const _x1 = x1.filter((_, i) => group[i] === g)
        const _x2 = x2.filter((_, i) => group[i] === g)
        this.r.push(pairedCorrelation(_x1, _x2))
      }
    } else {
      this.r.push(pairedCorrelation(x1, x2))
    }
    this.r2 = this.r.map((value) => value ** 2)
  }
  /**
   * Group labels in result order, or `['-']` if ungrouped.
   *
   * 依结果顺序列出的组别，未分组时为 `['-']`。
   */
  group: (number | string)[] = ['-']
  /**
   * Pearson correlations by group.
   *
   * 各组的 Pearson 相关系数。
   */
  r: number[] = []
  /**
   * Squared Pearson correlations by group.
   *
   * 各组的 Pearson 相关系数平方。
   */
  r2: number[] = []
}
