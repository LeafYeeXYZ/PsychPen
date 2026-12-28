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
 * Corralation between two variables
 *
 * 重测信度/复本信度
 */
export class CorrReliability {
  /**
   * Corralation between two variables
   *
   * 重测信度/复本信度
   * @param x1 data set 1
   * @param x2 data set 2
   * @param group if provided, calculate the correlation between the two variables in each group
   * @example
   * ```typescript
   * const x1 = Array.from({length:100},() => Math.random())
   * const x2 = Array.from({length:100},() => Math.random())
   * const group = Array.from({length:100},() => Math.random() > 0.5 ? 1 : 0)
   * const result = new CorrReliability(x1, x2, group)
   * console.log(result)
   * ```
   * @throws {Error} x1, x2 and group must have the same length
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
   * Groups
   *
   * 分组
   */
  group: (number | string)[] = ['-']
  /**
   * Correlation coefficient
   *
   * 相关系数
   */
  r: number[] = []
  /**
   * Coefficient of determination
   *
   * 决定系数
   */
  r2: number[] = []
}
