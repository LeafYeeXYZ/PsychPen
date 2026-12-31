import {
  betaCritical,
  betaTail,
  logFTailConstant,
  positiveQuantile,
  regularizedGamma,
} from './utils.ts'

/**
 * Returns the upper-tail probability of an F statistic by default.
 *
 * 默认返回 F 统计量的右尾概率。
 *
 * @param f - Nonnegative F statistic.
 *
 * 非负 F 统计量。
 *
 * @param df1 - Positive numerator degrees of freedom.
 *
 * 分子自由度，须为正数。
 *
 * @param df2 - Positive denominator degrees of freedom.
 *
 * 分母自由度，须为正数。
 *
 * @param twoside - Double the smaller tail probability.
 *
 * 取较小尾概率的两倍。
 */
export function f2p(f: number, df1: number, df2: number, twoside = false): number {
  if (df1 <= 0) {
    throw new Error('df1 must be greater than 0')
  }
  if (df2 <= 0) {
    throw new Error('df2 must be greater than 0')
  }
  if (f < 0) {
    throw new Error('f must be greater than or equal to 0')
  }
  if (f === 0) {
    return twoside ? 0 : 1
  }
  if (f === Number.POSITIVE_INFINITY) {
    return 0
  }
  // A chi-square variable divided by its degrees of freedom converges to 1 as df grows.
  if (df1 === Infinity || df2 === Infinity) {
    if (df1 === df2) return f === 1 ? (twoside ? 1 : 0.5) : Number(!twoside && f < 1)
    const lower = df1 === Infinity
    const a = (lower ? df2 : df1) / 2
    const x = lower ? a / f : a * f
    const p = regularizedGamma(a, x, lower ? 'lower' : 'upper')
    return twoside ? 2 * Math.min(p, regularizedGamma(a, x, lower ? 'upper' : 'lower')) : p
  }
  if (f > 1e100 && df2 < 8 && df1 >= 1) {
    const logTail = logFTailConstant(df1 / 2, df2 / 2) - (df2 / 2) * Math.log(f)
    const p = Math.exp(logTail)
    return twoside ? 2 * Math.min(p, -Math.expm1(logTail)) : p
  }
  const ratio = (df1 / df2) * f
  const p = betaTail(df1 / 2, df2 / 2, ratio)
  if (!twoside) return p
  return Math.min(1, 2 * (p <= 0.5 ? p : betaTail(df2 / 2, df1 / 2, 1 / ratio)))
}

/**
 * Returns the upper critical value of the F distribution.
 *
 * 返回 F 分布的上侧临界值。
 *
 * @param p - Probability in [0, 1].
 *
 * 概率，取值范围为 [0, 1]。
 *
 * @param df1 - Positive numerator degrees of freedom.
 *
 * 分子自由度，须为正数。
 *
 * @param df2 - Positive denominator degrees of freedom.
 *
 * 分母自由度，须为正数。
 *
 * @param twoside - The upper-tail probability is `p / 2` if true and `p` otherwise.
 *
 * 双侧检验取 `p / 2` 为右尾概率，单侧检验取 `p`。
 */
export function p2f(p: number, df1: number, df2: number, twoside = false): number {
  if (df1 <= 0) {
    throw new Error('df1 must be greater than 0')
  }
  if (df2 <= 0) {
    throw new Error('df2 must be greater than 0')
  }
  if (!(p >= 0 && p <= 1)) throw new Error('p must be between 0 and 1')
  if (p === 1 && !twoside) {
    return 0
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  // Taking the reciprocal swaps the degrees of freedom and lets us invert the smaller tail.
  const tail = twoside ? p / 2 : p
  if (tail > 0.5) return 1 / p2f(1 - tail, df2, df1)
  if (df1 === Infinity || df2 === Infinity) {
    if (df1 === df2) return 1
    return positiveQuantile(1, (v) => f2p(v, df1, df2) > tail)
  }
  if (tail < 1e-100 && df2 < 8 && df1 >= 1) {
    const logTail = Math.log(p) - (twoside ? Math.LN2 : 0)
    return Math.exp((logFTailConstant(df1 / 2, df2 / 2) - logTail) / (df2 / 2))
  }
  return (df2 / df1) * betaCritical(tail, df1 / 2, df2 / 2)
}
