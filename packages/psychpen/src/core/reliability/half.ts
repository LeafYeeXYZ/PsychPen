import { tx } from '../../locale.ts'
import { isMatrix } from '../../validation.ts'
import { CorrReliability } from './corr.ts'

export function spearmanBrown(r: number) {
  if (1 + r <= Number.EPSILON)
    throw new Error(
      tx(
        '两半得分完全负相关，无法进行分半信度修正',
        'Perfect negative correlation between halves makes the split-half correction undefined',
      ),
    )
  return (2 * r) / (1 + r)
}

function halfScores(input: number[] | number[][]) {
  if (!input.length) throw new Error(tx('请为每半选择题目', 'Select items for each half'))
  if (!isMatrix(input)) {
    for (let i = 0; i < input.length; i++)
      if (typeof input[i] !== 'number')
        throw new Error(tx('题目数据格式不一致', 'Inconsistent item formats'))
    return input
  }
  if (!input.every(Array.isArray))
    throw new Error(tx('题目数据格式不一致', 'Inconsistent item formats'))
  const n = input[0].length
  if (input.some((item) => item.length !== n))
    throw new Error(tx('题目的样本量不一致', 'Items have different sample sizes'))
  // Shifting each item preserves the correlation and avoids summing large baselines.
  const totals = Array<number>(n).fill(0)
  for (const col of input) for (let i = 0; i < n; i++) totals[i] += col[i] - col[0]
  return totals
}

/**
 * Split-half reliability with Spearman–Brown correction.
 *
 * 经 Spearman–Brown 公式校正的分半信度。
 */
export class HalfReliability {
  /**
   * Estimate full-test reliability from the correlation between the two half-test totals.
   *
   * 用两半测验总分之间的相关系数估计整份测验的信度。
   *
   * @param firstHalf - First-half totals or item columns.
   *
   * 前半测验的总分或各题得分列。
   *
   * @param lastHalf - Second-half totals or item columns in the same participant order.
   *
   * 后半测验的总分或各题得分列，被试顺序须与前半一致。
   *
   * @param group - Optional labels for separate estimates by group.
   *
   * 可选的分组标签，用于分组估计信度。
   *
   * @throws If lengths differ, either half lacks variation, or the correction is undefined.
   *
   * 各列长度不同、任一半测验的总分无变异或校正系数无定义时抛出错误。
   */
  constructor(
    firstHalf: number[] | number[][],
    lastHalf: number[] | number[][],
    group?: (number | string)[],
  ) {
    const first = halfScores(firstHalf)
    const last = halfScores(lastHalf)
    const paired = new CorrReliability(first, last, group)
    this.group = paired.group
    this.r = paired.r.map(spearmanBrown)
    this.r2 = this.r.map((value) => value ** 2)
  }
  /**
   * Group labels in result order, or `['-']` if ungrouped.
   *
   * 依结果顺序列出的组别，未分组时为 `['-']`。
   */
  group: (number | string)[] = ['-']
  /**
   * Corrected reliability by group, 2r / (1 + r).
   *
   * 各组校正后的信度，计算式为 2r / (1 + r)。
   */
  r: number[] = []
  /**
   * Squared corrected reliability by group.
   *
   * 各组校正后信度的平方。
   */
  r2: number[] = []
}
