import { p2t, t2p } from '../distribution'

export const alternatives = ['two.sided', 'less', 'greater'] as const
export type Alternative = (typeof alternatives)[number]

/** 单尾检验保留差异的符号。置信区间与备择假设的方向一致。 */
export function inferT(
  estimate: number,
  mu: number,
  sem: number,
  df: number,
  alpha: number,
  alternative: Alternative,
) {
  if (!(alpha > 0 && alpha < 1)) throw new Error('显著性水平须大于 0 且小于 1')
  if (!Number.isFinite(mu)) throw new Error('请输入有效的检验值')
  if (!Number.isFinite(sem) || sem <= 0 || sem < 10 * Number.EPSILON * Math.abs(estimate))
    throw new Error('样本或配对差值的标准误过小，无法进行 t 检验')
  if (!Number.isFinite(df) || df <= 0) throw new Error('没有足够的有效记录进行 t 检验')
  const t = (estimate - mu) / sem
  const both = alternative === 'two.sided'
  const tail = t2p(t, df, both)
  const reverse = alternative === 'greater' ? t < 0 : alternative === 'less' && t > 0
  const p = reverse ? 1 - tail : tail
  const halfWidth = p2t(alpha, df, both) * sem
  const ci: [number, number] = [
    alternative === 'less' ? Number.NEGATIVE_INFINITY : estimate - halfWidth,
    alternative === 'greater' ? Number.POSITIVE_INFINITY : estimate + halfWidth,
  ]
  return { t, p, ci }
}
