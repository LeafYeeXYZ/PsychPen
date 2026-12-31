import { gammaWeight, positiveQuantile, regularizedGamma, upperRegGamma } from './utils.ts'
import { p2z } from './z.ts'

/**
 * Returns the upper-tail probability of a chi-square statistic.
 *
 * 计算卡方统计量的右尾概率。
 *
 * @param c - Nonnegative chi-square statistic.
 *
 * 非负卡方统计量。
 *
 * @param df - Degrees of freedom, at least 1.
 *
 * 自由度，至少为 1。
 */
export function c2p(c: number, df: number): number {
  if (df < 1) {
    throw new Error('degree of freedom must be greater than 0')
  }
  if (c < 0) {
    throw new Error('chi-square value must be greater than or equal to 0')
  }
  if (c === 0) {
    return 1
  }
  if (c === Number.POSITIVE_INFINITY) {
    return 0
  }
  if (df === Infinity) return 1
  return upperRegGamma(df / 2, c / 2)
}

/**
 * Returns the chi-square critical value with upper-tail probability `p`.
 *
 * 返回右尾概率为 `p` 的卡方临界值。
 *
 * @param p - Probability in [0, 1].
 *
 * 概率，取值范围为 [0, 1]。
 *
 * @param df - Degrees of freedom, at least 1.
 *
 * 自由度，至少为 1。
 */
export function p2c(p: number, df: number): number {
  if (df < 1) {
    throw new Error('degree of freedom must be greater than 0')
  }
  if (!(p >= 0 && p <= 1)) {
    throw new Error('p value must be between 0 and 1')
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  if (p === 1) {
    return 0
  }
  if (df === Infinity) return Infinity
  if (df === 2) return -2 * Math.log(p)
  // Refine the Wilson–Hilferty estimate in log space using the smaller tail to avoid cancellation.
  const a = df / 2,
    scale = 2 / (9 * df)
  const distance = (x: number) =>
    p > 0.5 ? 1 - p - regularizedGamma(a, x / 2, 'lower') : upperRegGamma(a, x / 2) - p
  let x = df * (1 - scale - p2z(p) * Math.sqrt(scale)) ** 3
  for (let i = 0; i < 12 && x > 0 && Number.isFinite(x); i++) {
    const delta = distance(x)
    const step = delta / gammaWeight(a, x / 2)
    if (Math.abs(step) <= 4e-15 || Math.abs(delta) < Math.min(p, 1 - p) * 4e-15) return x
    if (!(Math.abs(step) < 4)) break
    x *= Math.exp(step)
  }
  return positiveQuantile(df, (v) => distance(v) > 0)
}
