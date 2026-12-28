import {
  betaCritical,
  betaTail,
  logFTailConstant,
  positiveQuantile,
  regularizedGamma,
} from './utils.ts'

/**
 * F distribution f value to p value
 * P value is the probability of f value to the right tail if twoside is false
 * otherwise, use equal tails
 *
 * f 分布的 f 值转 p 值
 * 如果是单尾检验，p 值是 f 值右尾的概率
 * 如果是双尾检验，p 值为较小的尾部概率的两倍
 * @param f f value
 * @param df1 degree of freedom 1
 * @param df2 degree of freedom 2
 * @param twoside two side or not (default is false)
 * @returns p value
 * @throws {Error} df1 must be greater than 0
 * @throws {Error} df2 must be greater than 0
 * @throws {Error} f must be greater than or equal to 0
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
  // 无限自由度的卡方均方趋于 1。直接取另一项对应的尾部。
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
 * F distribution p value to f value
 * P value is the probability of f value to the right tail if twoside is false
 * otherwise, use equal tails
 *
 * f 分布的 p 值转 f 值
 * 如果是单尾检验，p 值是 f 值右尾的概率
 * 如果是双尾检验，返回右尾概率为 p / 2 的临界值
 * @param p p value
 * @param df1 degree of freedom 1
 * @param df2 degree of freedom 2
 * @param twoside two side or not (default is false)
 * @returns f value
 * @throws {Error} df1 must be greater than 0
 * @throws {Error} df2 must be greater than 0
 */
export function p2f(p: number, df1: number, df2: number, twoside = false): number {
  // 参数验证
  if (df1 <= 0) {
    throw new Error('df1 must be greater than 0')
  }
  if (df2 <= 0) {
    throw new Error('df2 must be greater than 0')
  }
  if (!(p >= 0 && p <= 1)) throw new Error('p must be between 0 and 1')
  // 特殊值快速处理
  if (p === 1 && !twoside) {
    return 0
  }
  if (p === 0) {
    return Number.POSITIVE_INFINITY
  }
  // 用 F 的倒数交换自由度，始终在概率较小的一侧搜索。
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
