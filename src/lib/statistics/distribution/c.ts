import { chisquare } from 'jstat-esm'

import { upperRegGamma } from './utils.ts'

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
  if (p < 0 || p > 1) {
    throw new Error('p value must be between 0 and 1')
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  if (p === 1) {
    return 0
  }
  if (p > 1e-8) return chisquare.inv(1 - p, df)
  // 1 - p 在极小右尾概率下可能变成 1，直接在右尾搜索。
  let low = 0,
    high = df
  while (c2p(high, df) > p) high *= 2
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2
    if (c2p(mid, df) > p) low = mid
    else high = mid
  }
  return (low + high) / 2
}

/**
 * Generate a random number from chi-square distribution
 *
 * 从卡方分布中生成一个随机数
 * @param df degree of freedom
 * @returns random number from chi-square distribution
 */
export function randomChi2(df: number): number {
  return chisquare.sample(df)
}
