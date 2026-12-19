import { corr, mean } from '../base.ts'

function halfScores(input: number[] | number[][]) {
  if (!input.length) throw new Error('分半数据不能为空')
  if (input.every((item) => typeof item === 'number')) return input
  if (!input.every(Array.isArray)) throw new Error('题目数据格式不一致')
  const n = input[0].length
  if (input.some((item) => item.length !== n)) throw new Error('题目的样本量不一致')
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
    if (first.length !== last.length || (group && first.length !== group.length)) {
      throw new Error('firstHalf, lastHalf and group must have the same length')
    }
    if (group) {
      this.group = Array.from(new Set(group)).toSorted((a, b) => Number(a) - Number(b))
      for (const g of this.group) {
        const result = corr(
          first.filter((_, i) => group[i] === g),
          last.filter((_, i) => group[i] === g),
        )
        const r = (2 * result) / (1 + result)
        this.r.push(r)
        this.r2.push(r ** 2)
      }
    } else {
      const result = corr(first, last)
      const r = (2 * result) / (1 + result)
      this.r.push(r)
      this.r2.push(r ** 2)
    }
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
