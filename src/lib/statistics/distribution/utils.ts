const LOG_SQRT_2PI = Math.log(2 * Math.PI) / 2
const GAMMA_C = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
]

/** 从单调概率函数反查正值分布的分位数。只用较小一侧的概率比较，避免极端分位点的相消。 */
export function positiveQuantile(high: number, below: (x: number) => boolean) {
  if (!Number.isFinite(high) || high <= 0) return NaN
  let low = 0
  while (below(high)) {
    if (high === Number.MAX_VALUE) return Infinity
    low = high
    high = Math.min(2 * high, Number.MAX_VALUE)
  }
  // 先收缩到分位数所在的数量级，再以双精度尾数的精度二分。
  while (low === 0 && high > Number.MIN_VALUE && !below(high / 2)) high /= 2
  for (let i = 0; i < 60; i++) {
    const mid = low + (high - low) / 2
    if (mid === low || mid === high) return mid
    if (below(mid)) low = mid
    else high = mid
  }
  return low + (high - low) / 2
}

export function upperRegGamma(shape: number, x: number) {
  return regularizedGamma(shape, x, 'upper')
}

/** 小 x 用级数，大 x 用连分式，直接计算较小一侧以保留尾部精度。 */
export function regularizedGamma(shape: number, x: number, tail: 'lower' | 'upper') {
  if (x === 0) return tail === 'lower' ? 0 : 1
  if (x === Infinity) return tail === 'lower' ? 1 : 0
  const scale = Math.exp(-x + shape * Math.log(x) - gammaln(shape))
  if (x < shape + 1) {
    let term = 1 / shape
    let series = term
    for (let n = 1; n <= 100000; n++) {
      term *= x / (shape + n)
      series += term
      if (term <= 1e-15 * series) break
    }
    const lower = Math.min(1, scale * series)
    return tail === 'lower' ? lower : 1 - lower
  }
  const tiny = 1e-280
  let b = x + 1 - shape
  let c = 1 / tiny
  let d = 1 / b
  let fraction = d
  for (let n = 1; n <= 10000; n++) {
    const a = n * (shape - n)
    b += 2
    d = b + a * d
    if (Math.abs(d) < tiny) d = tiny
    c = b + a / c
    if (Math.abs(c) < tiny) c = tiny
    d = 1 / d
    const factor = d * c
    fraction *= factor
    if (Math.abs(factor - 1) < 1e-15) break
  }
  const upper = scale * fraction
  return tail === 'upper' ? upper : 1 - upper
}

export function gammaln(x: number): number {
  if (x < 0.5) {
    return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * x)) - gammaln(1 - x)
  }
  const x_ = x - 1
  let t = GAMMA_C[0]
  for (let i = 1; i < 9; i++) {
    t += GAMMA_C[i] / (x_ + i)
  }
  const tmp = x_ + 7.5
  return LOG_SQRT_2PI + (x_ + 0.5) * Math.log(tmp) - tmp + Math.log(t)
}

export function betacf(x: number, a: number, b: number): number {
  const fpmin = 1e-30
  const eps = 3e-14
  const maxIter = 1000

  const qab = a + b
  const qap = a + 1
  const qam = a - 1

  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < fpmin) {
    d = fpmin
  }
  d = 1 / d
  let h = d

  for (let m = 1; m <= maxIter; m++) {
    const m2 = 2 * m
    // 第一次迭代
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    c = 1 + aa / c
    if (Math.abs(d) < fpmin) {
      d = fpmin
    }
    if (Math.abs(c) < fpmin) {
      c = fpmin
    }
    d = 1 / d
    const del = d * c
    h *= del
    // 第二次迭代
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    c = 1 + aa / c
    if (Math.abs(d) < fpmin) {
      d = fpmin
    }
    if (Math.abs(c) < fpmin) {
      c = fpmin
    }
    d = 1 / d
    const delNext = d * c
    h *= delNext
    // 提前退出条件
    if (Math.abs(del - 1) < eps && Math.abs(delNext - 1) < eps) {
      break
    }
  }
  return h
}

export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) {
    return 0
  }
  if (x >= 1) {
    return 1
  }

  const bt = Math.exp(
    gammaln(a + b) - gammaln(a) - gammaln(b) + a * Math.log(x) + b * Math.log1p(-x),
  )

  const symmetryPoint = (a + 1) / (a + b + 2)
  return x < symmetryPoint ? (bt * betacf(x, a, b)) / a : 1 - (bt * betacf(1 - x, b, a)) / b
}
