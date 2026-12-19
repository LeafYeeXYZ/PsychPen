import { studentt } from 'jstat-esm'

import { ibeta } from './utils.ts'

/**
 * Student's t-distribution t value to p value
 * P value is the probability of the |t| to the right tail if twoside is false
 * otherwise, P value is the probability of the -|t| to the left tail and |t| to the right tail
 *
 * 把 t 分布的 t 值转换为显著性概率值 p
 * 即如果是单侧检验，p 值表示 |t| 的右尾概率
 * 如果是双侧检验，p 值表示 -|t| 的左尾概率和 |t| 的右尾概率
 * @param t t value
 * @param df degree of freedom
 * @param twoside two side or not (default is true)
 * @returns p value
 * @throws {Error} degree of freedom must be greater than 0
 */
export function t2p(t: number, df: number, twoside = true): number {
  if (df <= 0) {
    throw new Error('degree of freedom must be greater than 0')
  }
  const x: number = Math.abs(t)
  if (x === Number.POSITIVE_INFINITY) {
    return 0
  }
  if (x === 0 && twoside) {
    return 1
  }
  if (x === 0 && !twoside) {
    return 0.5
  }
  const ratio = (x * x) / df
  // 只在 t 靠近 0 时用中心概率求补。自由度大时，即使 t² < df，尾概率也可能远小于机器精度。
  const p =
    x <= 1 && ratio < 1
      ? 1 - ibeta(ratio / (1 + ratio), 0.5, df / 2)
      : ibeta(1 / (1 + ratio), df / 2, 0.5)
  return twoside ? p : p / 2
}

/**
 * Student's t-distribution p value to t value
 * P value means the probability of the |t| to the right tail if twoside is false
 * otherwise, P value means the probability of the -|t| to the left tail and |t| to the right tail
 *
 * 把 t 分布的显著性概率值 p 转换为 t 值
 * 即如果是单侧检验，p 值表示 |t| 的右尾概率
 * 如果是双侧检验，p 值表示 -|t| 的左尾概率和 |t| 的右尾概率
 * @param p p value
 * @param df degree of freedom
 * @param twoside two side or not (default is true)
 * @returns t value
 * @throws {Error} degree of freedom must be greater than 0
 */
export function p2t(p: number, df: number, twoside = true): number {
  if (df <= 0) {
    throw new Error('degree of freedom must be greater than 0')
  }
  if (!(p >= 0 && p <= 1)) throw new Error('p must be between 0 and 1')
  if (p === 0.5 && !twoside) {
    return 0
  }
  if (p === 1) {
    return twoside ? 0 : Number.NEGATIVE_INFINITY
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  // 调整p值(单侧转换)
  const _p = twoside ? p / 2 : p
  return -studentt.inv(_p, df)
}

/**
 * Generate a random number from a t distribution
 *
 * 从 t 分布中生成一个随机数
 * @param df degree of freedom
 * @returns random number from a t distribution
 */
export function randomT(df: number): number {
  return studentt.sample(df)
}
