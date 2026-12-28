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
  // 正比例缩放不影响两半的相关，直接累计各题相对首例的分差。
  const totals = Array<number>(n).fill(0)
  for (const col of input) for (let i = 0; i < n; i++) totals[i] += col[i] - col[0]
  return totals
}

/**
 * Half reliability
 *
 * 分半信度
 */
export class HalfReliability {
  /**
   * Half reliability
   *
   * 分半信度
   * @param firstHalf first half of the data set
   * @param lastHalf last half of the data set
   * @param group if provided, calculate the reliability between the two halves in each group
   * @example
   * ```typescript
   * const firstHalf = Array.from({length:100},() => Math.random())
   * const lastHalf = Array.from({length:100},() => Math.random())
   * const group = Array.from({length:100},() => Math.random() > 0.5 ? 1 : 0)
   * const result = new HalfReliability(firstHalf, lastHalf, group)
   * console.log(result)
   * ```
   * @throws {Error} firstHalf, lastHalf and group must have the same length
   * @throws {Error} firstHalf items must have the same length
   * @throws {Error} lastHalf items must have the same length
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
   * Groups
   *
   * 分组
   */
  group: (number | string)[] = ['-']
  /**
   * Adjusted correlation coefficient (2 * r / (1 + r))
   *
   * 调整后的相关系数 (2 * r / (1 + r))
   */
  r: number[] = []
  /**
   * Adjusted correlation coefficient squared
   *
   * 调整后的相关系数平方
   */
  r2: number[] = []
}
