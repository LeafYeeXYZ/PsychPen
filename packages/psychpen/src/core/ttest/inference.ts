import { tx } from '../../locale.ts'
import { choice } from '../../validation.ts'
import { mean } from '../base.ts'
import { p2t, t2p } from '../distribution/index.ts'
import { spread } from '../moments.ts'

/**
 * Supported test directions in two-sided, lower-tail and upper-tail order.
 *
 * 支持的检验方向，依次为双侧、左尾和右尾。
 */
export const alternatives = ['two.sided', 'less', 'greater'] as const

/**
 * Test for a difference in either direction (`'two.sided'`) or only in the lower (`'less'`) or upper (`'greater'`) direction.
 *
 * 双侧检验用 `'two.sided'`，单侧检验按备择假设的方向选 `'less'`（小于）或 `'greater'`（大于）。
 */
export type Alternative = (typeof alternatives)[number]

// Retain the rounding error when restoring the origin so small mean differences survive subtraction.
export function sampleStats(data: number[]) {
  const { origin, offset, sd } = spread(data)
  const value = origin + offset
  if (Math.abs(offset) > Math.abs(origin) / 2 || !Number.isFinite(value))
    return { mean: mean(data), remainder: 0, sd }
  return { mean: value, remainder: offset - (value - origin), sd }
}

export function independentStats(a: number[], b: number[]) {
  const x = sampleStats(a),
    y = sampleStats(b)
  const total = a.length + b.length - 2
  const pooled = Math.hypot(
    x.sd * Math.sqrt((a.length - 1) / total),
    y.sd * Math.sqrt((b.length - 1) / total),
  )
  return { x, y, pooled, difference: x.mean - y.mean + (x.remainder - y.remainder) }
}

/**
 * Compute the p-value and confidence interval for the chosen alternative.
 *
 * 按备择假设计算 p 值和置信区间。
 */
export function inferT(
  estimate: number,
  mu: number,
  sem: number,
  df: number,
  alpha: number,
  alternative: Alternative,
  remainder = 0,
) {
  choice(alternative, alternatives)
  if (!(alpha > 0 && alpha < 1))
    throw new Error(
      tx('显著性水平须大于 0 且小于 1', 'The significance level must lie strictly between 0 and 1'),
    )
  if (!Number.isFinite(mu)) throw new Error(tx('请输入有效的检验值', 'Enter a valid test value'))
  // Scale the precision check by the difference so a shared shift cannot invalidate the test.
  const delta = estimate - mu + remainder
  if (
    !Number.isFinite(delta) ||
    !Number.isFinite(sem) ||
    sem <= 0 ||
    sem < 10 * Number.EPSILON * Math.abs(delta)
  )
    throw new Error(
      tx(
        '样本或配对差值的标准误过小，无法进行 t 检验',
        'The standard error of the sample or paired differences is too small for a t-test',
      ),
    )
  if (!Number.isFinite(df) || df <= 0)
    throw new Error(tx('没有足够的有效记录进行 t 检验', 'Too few valid observations for a t-test'))
  const t = delta / sem
  const both = alternative === 'two.sided'
  const tail = t2p(t, df, both)
  const reverse = alternative === 'greater' ? t < 0 : alternative === 'less' && t > 0
  const p = reverse ? 1 - tail : tail
  const halfWidth = p2t(alpha, df, both) * sem
  const ci: [number, number] = [
    alternative === 'less' ? Number.NEGATIVE_INFINITY : estimate + (remainder - halfWidth),
    alternative === 'greater' ? Number.POSITIVE_INFINITY : estimate + (remainder + halfWidth),
  ]
  return { t, p, ci, delta }
}
