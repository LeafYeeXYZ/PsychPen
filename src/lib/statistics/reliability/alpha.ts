import { tx } from '../../locale.ts'
import { sum, vari } from '../base.ts'

/**
 * Homogeneity reliability (Cronbach's alpha)
 *
 * 同质性信度 (克伦巴赫α系数)
 */
export class AlphaRealiability {
  /**
   * Homogeneity reliability (Cronbach's alpha)
   *
   * 同质性信度 (克伦巴赫α系数)
   * @param items an 2D array of items, each element in the array is an item with scores
   * @param group if provided, calculate the reliability between the items in each group
   * @example
   * ```typescript
   * const items = [
   *   [1, 2, 3, 4, 5],
   *   [2, 3, 4, 5, 6],
   *   [3, 4, 5, 6, 7]
   * ]
   * const result = new AlphaRealiability(items)
   * console.log(result)
   * ```
   * @throws {Error} items must have at least two items
   * @throws {Error} items and group must have the same length
   */
  constructor(items: number[][], group?: (number | string)[]) {
    const k = items.length
    if (k < 2) {
      throw new Error('items must have at least two items')
    }
    const n = items[0].length
    if (items.some((item) => item.length !== n) || (group && n !== group.length)) {
      throw new Error('items and group must have the same length')
    }
    if (n < 2)
      throw new Error(tx('每组至少需要两个有效样本', 'Each group needs at least two valid cases'))
    if (group) this.group = Array.from(new Set(group)).toSorted((a, b) => Number(a) - Number(b))
    for (const g of this.group) {
      const samples = group ? items.map((item) => item.filter((_, i) => group[i] === g)) : items
      if (samples[0].length < 2)
        throw new Error(tx('每组至少需要两个有效样本', 'Each group needs at least two valid cases'))
      const total = samples[0].map((_, i) => sum(samples.map((item) => item[i])))
      const totalVariance = vari(total)
      if (!totalVariance || total.every((score) => score === total[0]))
        throw new Error(
          tx('题目总分没有变异，无法计算信度', 'Reliability requires variation in total scores'),
        )
      this.alpha.push((k / (k - 1)) * (1 - sum(samples.map((item) => vari(item))) / totalVariance))
    }
  }
  /**
   * Groups
   *
   * 分组
   */
  group: (number | string)[] = ['-']
  /**
   * Cronbach's alpha
   *
   * 克伦巴赫α系数
   */
  alpha: number[] = []
}
