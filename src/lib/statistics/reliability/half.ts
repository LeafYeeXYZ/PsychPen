import { tx } from '../../locale.ts'
import { mean } from '../base.ts'
import { CorrRealiability } from './corr.ts'

function halfScores(input: number[] | number[][]) {
  if (!input.length) throw new Error(tx('请为每半选择题目', 'Select items for each half'))
  if (input.every((item) => typeof item === 'number')) return input
  if (!input.every(Array.isArray))
    throw new Error(tx('题目数据格式不一致', 'Inconsistent item formats'))
  const n = input[0].length
  if (input.some((item) => item.length !== n))
    throw new Error(tx('题目的样本量不一致', 'Items have different sample sizes'))
  return Array.from({ length: n }, (_, i) => mean(input.map((item) => item[i])))
}

/**
 * Half reliability
 *
 * 分半信度
 */
export class HalfRealiability {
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
   * const result = new HalfRealiability(firstHalf, lastHalf, group)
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
    const paired = new CorrRealiability(first, last, group)
    this.group = paired.group
    this.r = paired.r.map((r) => {
      if (1 + r <= Number.EPSILON)
        throw new Error(
          tx(
            '两半得分完全负相关，无法进行分半信度修正',
            'Perfect negative correlation between halves makes the split-half correction undefined',
          ),
        )
      return (2 * r) / (1 + r)
    })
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
