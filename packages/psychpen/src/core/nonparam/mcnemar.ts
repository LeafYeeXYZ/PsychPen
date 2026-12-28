import { tx } from '../../locale.ts'
import { c2p } from '../distribution/c.ts'
import { ibeta } from '../distribution/utils.ts'

/** b、c 是两种方向的不一致对。零假设下二项分布对称，直接取较小侧的累积概率。 */
export function mcnemar(b: number, c: number) {
  if (![b, c, b + c].every((v) => Number.isSafeInteger(v) && v >= 0))
    throw new RangeError(tx('请填写非负整数频数', 'Supply nonnegative integer counts'))
  if (!b && !c) return null
  const difference = Math.abs(b - c)
  const chi = Math.max(0, difference - 1) ** 2 / (b + c)
  const exact = difference <= 1 ? 1 : 2 * ibeta(0.5, Math.max(b, c), Math.min(b, c) + 1)
  return { chi, p: c2p(chi, 1), exact }
}
