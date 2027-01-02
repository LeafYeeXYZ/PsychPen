import { tx } from '../../locale.ts'
import { betaWeight, betaTail, betaCritical, regularizedGamma } from './utils.ts'
import { z2p } from './z.ts'

// Recur from the Poisson mode in both directions. Relative weights avoid underflow in exp(−u).
export function mixture(
  a: number,
  b: number,
  r: number,
  u: number,
  offset: number,
  lower = false,
  cutoff = 1e-17,
) {
  const m = Math.floor(u)
  const shape = a + m
  const w = betaWeight(shape, b, r)
  const center = lower ? betaTail(b, shape, 1 / r, w) : betaTail(shape, b, r, w)
  const x = r / (1 + r)
  let sum = center,
    mass = 1
  let weight = 1,
    tail = center,
    step = (lower ? -w : w) / shape
  for (let j = m; j > 0; j--) {
    weight *= (j + offset) / u
    if (weight < cutoff) break
    step *= (a + j) / (x * (a + j - 1 + b))
    tail = Math.max(0, tail - step)
    sum += weight * tail
    mass += weight
  }
  weight = 1
  tail = center
  step = (lower ? -w : w) / shape
  for (let j = m; ; j++) {
    weight *= u / (j + 1 + offset)
    if (weight < cutoff) break
    tail = Math.min(1, tail + step)
    step *= (x * (a + j + b)) / (a + j + 1)
    sum += weight * tail
    mass += weight
  }
  return sum / mass
}

/**
 * Returns F-test power as a function of noncentrality λ. For t tests, use `df1 = 1` and λ = δ².
 *
 * 返回以非中心参数 λ 为自变量的 F 检验功效函数。用于 t 检验时，取 `df1 = 1`、λ = δ²。
 *
 * @param oneTailed - Use a one-sided t test with δ ≥ 0.
 *
 * 使用 δ ≥ 0 的单侧 t 检验。
 */
export function noncentralPower(alpha: number, df1: number, df2: number, oneTailed = false) {
  if (
    !(alpha > 0 && alpha < 1 && df1 > 0 && df2 > 0 && Number.isFinite(df1 + df2)) ||
    (oneTailed && df1 !== 1)
  )
    throw Error(tx('检验水平或自由度无效', 'Invalid significance level or degrees of freedom'))
  const negative = oneTailed && alpha > 0.5
  const tail = oneTailed ? 2 * Math.min(alpha, 1 - alpha) : alpha
  const a = df1 / 2,
    b = df2 / 2
  // Invert the smaller tail for the critical ratio F × df1 / df2. For t tests, F = t².
  const ratio =
    tail === 1 ? 0 : tail > 0.5 ? 1 / betaCritical(1 - tail, b, a) : betaCritical(tail, a, b)
  return (lambda: number) => {
    if (!(lambda >= 0 && Number.isFinite(lambda)))
      throw Error(tx('非中心参数无效', 'Invalid noncentrality parameter'))
    if (lambda === 0) return alpha
    const delta = Math.sqrt(lambda)
    if (ratio === 0) return z2p(delta)
    if (!Number.isFinite(ratio))
      throw Error(
        tx(
          '临界值超出可计算范围，请核对显著性水平',
          'Critical value out of range. Check the significance level',
        ),
      )
    // Beyond this bound, rejection fails only in negligible normal or chi-square tails.
    if (delta > 10 + Math.sqrt(ratio) * (Math.sqrt(df2) + 10)) return 1
    const u = lambda / 2
    if (!Number.isSafeInteger(Math.floor(u)))
      throw Error(tx('非中心参数超出可计算范围', 'Noncentrality parameter out of range'))
    const even = mixture(a, b, ratio, u, 0)
    let power = even
    if (oneTailed) {
      // The half-integer terms in the one-sided t expansion have total weight erf(δ/√2).
      const odd = mixture(1, b, ratio, u, 0.5) * regularizedGamma(0.5, u, 'lower')
      power = negative ? 1 - (even - odd) / 2 : (even + odd) / 2
    }
    return Math.min(1, Math.max(alpha, power))
  }
}
