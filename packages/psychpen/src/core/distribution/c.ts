import { gammaWeight, positiveQuantile, regularizedGamma, upperRegGamma } from './utils.ts'
import { p2z } from './z.ts'

/**
 * Chi-square distribution chi-square value to p value
 * The probability is from chi-square value to the right tail
 *
 * 把卡方分布的卡方值转换为显著性概率值 p
 * p 值表示卡方值右尾的概率
 * @param c chi-square value
 * @param df degree of freedom
 * @returns p value
 * @throws {Error} degree of freedom must be greater than or equal to 1
 * @throws {Error} chi-square value must be greater than or equal to 0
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
 * Chi-square distribution p value to chi-square value
 * The probability is from chi-square value to the right tail
 *
 * 把卡方分布的显著性概率值 p 转换为卡方值
 * p 值表示卡方值右尾的概率
 * @param p p value
 * @param df degree of freedom
 * @returns chi-square value
 * @throws {Error} degree of freedom must be greater than or equal to 1
 * @throws {Error} p value must be between 0 and 1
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
  // Wilson–Hilferty 初值。以 log(x) 迭代，始终比较较小一侧的概率。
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
