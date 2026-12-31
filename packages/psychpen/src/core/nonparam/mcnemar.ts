import { tx } from '../../locale.ts'
import { c2p } from '../distribution/c.ts'
import { ibeta } from '../distribution/utils.ts'

/**
 * Run McNemar’s test on paired binary responses.
 *
 * 对配对的二分类结果做 McNemar 检验。
 *
 * @param b - Nonnegative integer count of changes from 0 to 1.
 *
 * 从 0 变为 1 的次数，须为非负整数。
 * @param c - Nonnegative integer count of changes from 1 to 0.
 *
 * 从 1 变为 0 的次数，须为非负整数。
 * @returns Continuity-corrected χ², its p-value and the two-sided exact p-value, or `null` if both counts are zero.
 *
 * 连续性校正后的 χ² 及其 p 值，以及双侧精确 p 值。两种变化次数均为零时返回 `null`。
 */
export function mcnemar(b: number, c: number) {
  if (![b, c, b + c].every((v) => Number.isSafeInteger(v) && v >= 0))
    throw new RangeError(tx('请填写非负整数频数', 'Supply nonnegative integer counts'))
  if (!b && !c) return null
  const difference = Math.abs(b - c)
  const chi = Math.max(0, difference - 1) ** 2 / (b + c)
  const exact = difference <= 1 ? 1 : 2 * ibeta(0.5, Math.max(b, c), Math.min(b, c) + 1)
  return { chi, p: c2p(chi, 1), exact }
}
