import { tx } from '../../locale.ts'
import { betacf, gammaln, positiveQuantile, regularizedGamma } from './utils.ts'
import { z2p } from './z.ts'

const logRootTwoPi = Math.log(2 * Math.PI) / 2

function correction(a: number) {
  if (a < 10) return gammaln(a) - (a - 0.5) * Math.log(a) + a - logRootTwoPi
  const t = 1 / (a * a)
  return (
    (1 / 12 +
      t * (-1 / 360 + t * (1 / 1260 + t * (-1 / 1680 + t * (1 / 1188 - (t * 691) / 360360))))) /
    a
  )
}

// x = r/(1+r)，y = 1/(1+r)。直接算 x^a y^b / B(a,b)，大自由度不相减两个巨大的 log Γ。
function betaWeight(a: number, b: number, r: number) {
  const log =
    a * (Math.log1p(b / a) - Math.log1p(1 / r)) +
    b * (Math.log1p(a / b) - Math.log1p(r)) +
    0.5 * Math.log((a * b) / (a + b)) -
    logRootTwoPi +
    correction(a + b) -
    correction(a) -
    correction(b)
  return Math.exp(log)
}

function betaTail(a: number, b: number, r: number, w: number) {
  return r > (a + 1) / (b + 1)
    ? (w * betacf(1 / (1 + r), b, a, r / (1 + r))) / b
    : 1 - (w * betacf(r / (1 + r), a, b, 1 / (1 + r))) / a
}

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

const quantile = (p: number, l: number, h: number) =>
  positiveQuantile(1, (r) => betaTail(l, h, r, betaWeight(l, h, r)) > p)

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
  const ratio = tail === 1 ? 0 : tail > 0.5 ? 1 / quantile(1 - tail, b, a) : quantile(tail, a, b)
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
