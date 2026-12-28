import { tx } from '../../locale.ts'
import { betaWeight, betaTail, betaCritical, regularizedGamma } from './utils.ts'
import { z2p } from './z.ts'

// 以 Poisson 众数为起点，向两侧递推权重和 I_y(b, a+j)。从相对权重归一化，避免 exp(-u) 下溢。
function mixture(a: number, b: number, r: number, u: number, offset: number) {
  const m = Math.floor(u)
  const shape = a + m
  const w = betaWeight(shape, b, r)
  const center = betaTail(shape, b, r, w)
  const x = r / (1 + r)
  let sum = center,
    mass = 1
  let weight = 1,
    tail = center,
    step = w / shape
  for (let j = m; j > 0; j--) {
    weight *= (j + offset) / u
    if (weight < 1e-17) break
    step *= (a + j) / (x * (a + j - 1 + b))
    tail = Math.max(0, tail - step)
    sum += weight * tail
    mass += weight
  }
  weight = 1
  tail = center
  step = w / shape
  for (let j = m; ; j++) {
    weight *= u / (j + 1 + offset)
    if (weight < 1e-17) break
    tail = Math.min(1, tail + step)
    step *= (x * (a + j + b)) / (a + j + 1)
    sum += weight * tail
    mass += weight
  }
  return sum / mass
}

// F 右尾和双尾 t 共用非中心 beta 展开。单尾 t 再加半整数项，权重总和为 erf(δ/√2)。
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
  // r 为临界 F × df1 / df2，t 设计中 df1=1、F=t²。反演时只比较较小尾概率。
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
    // 分子至少含 (Z+δ)²。分母卡方平方根超过 √df2+10 的概率至多 exp(-50)。
    if (delta > 10 + Math.sqrt(ratio) * (Math.sqrt(df2) + 10)) return 1
    const u = lambda / 2
    if (!Number.isSafeInteger(Math.floor(u)))
      throw Error(tx('非中心参数超出可计算范围', 'Noncentrality parameter out of range'))
    const even = mixture(a, b, ratio, u, 0)
    let power = even
    if (oneTailed) {
      const odd = mixture(1, b, ratio, u, 0.5) * regularizedGamma(0.5, u, 'lower')
      power = negative ? 1 - (even - odd) / 2 : (even + odd) / 2
    }
    return Math.min(1, Math.max(alpha, power))
  }
}
