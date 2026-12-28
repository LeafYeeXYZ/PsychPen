import { betaCritical, betaTail, logFTailConstant, upperRegGamma } from './utils.ts'
import { p2z } from './z.ts'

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
  // 小自由度用闭式解。df=2 时将 1 − x/q 有理化，避免尾部相消及 x² 溢出。
  let p
  if (df === Infinity) p = upperRegGamma(0.5, (x * x) / 2)
  else if (df === 1) p = (2 / Math.PI) * Math.atan(1 / x)
  else if (df === 2) {
    const q = Math.hypot(x, Math.SQRT2)
    p = x < 1 ? 1 - x / q : 2 / q / (q + x)
  } else if (x > 1e100 && df < 4) {
    p = Math.exp(logFTailConstant(0.5, df / 2) - df * Math.log(x))
  } else p = betaTail(0.5, df / 2, (x * x) / df)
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
  // 在较小一侧反查，双尾 p 很小时也不必先除以二。
  if (!twoside && p > 0.5) return -p2t(1 - p, df, false)
  const target = twoside ? p : 2 * p
  if (df === Infinity) return -p2z(target / 2)
  if (df === 1)
    return target > 0.5
      ? Math.tan(((1 - target) * Math.PI) / 2)
      : 1 / Math.tan((target * Math.PI) / 2)
  if (df === 2) return (Math.SQRT2 * (1 - target)) / Math.sqrt(target * (2 - target))
  if (target < 1e-100 && df < 4)
    return Math.exp((logFTailConstant(0.5, df / 2) - Math.log(target)) / df)
  if (target > 0.5) return Math.sqrt(df / betaCritical(1 - target, df / 2, 0.5))
  // Cornish–Fisher 的前两项给牛顿迭代提供接近解的初值。
  const z = -p2z(target / 2)
  const t = z * (1 + (z * z + 1) / (4 * df) + (5 * z ** 4 + 16 * z * z + 3) / (96 * df * df))
  return Math.sqrt(
    df * betaCritical(target, 0.5, df / 2, Number.isFinite(t * t) ? (t * t) / df : 1),
  )
}
