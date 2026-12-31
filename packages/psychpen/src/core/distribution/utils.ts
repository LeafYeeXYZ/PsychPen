const LOG_SQRT_2PI = Math.log(2 * Math.PI) / 2
const GAMMA_C = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
  1.5056327351493116e-7,
]

/**
 * Finds a positive quantile. `below(x)` must be true exactly when `x` is below the target.
 *
 * 求正分位数。`below(x)` 应当且仅当 `x` 小于目标分位数时返回真。
 */
export function positiveQuantile(high: number, below: (x: number) => boolean) {
  if (!Number.isFinite(high) || high <= 0) return NaN
  let low = 0
  while (below(high)) {
    if (high === Number.MAX_VALUE) return Infinity
    low = high
    high = Math.min(2 * high, Number.MAX_VALUE)
  }
  // Narrow the bracket to the quantile’s scale before bisecting to double precision.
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

// The atanh series preserves the quadratic term in x − log(1+x) near zero.
export function deviance(x: number) {
  if (Math.abs(x) > 0.1) return x - Math.log1p(x)
  const s = x / (2 + x),
    z = s * s
  const rest = 1 / 3 + z * (1 / 5 + z * (1 / 7 + z * (1 / 9 + z * (1 / 11 + z / 13))))
  return s * (x - 2 * z * rest)
}

// Temme’s expansion (DLMF §8.12.3–4, 7, 9). Expand both coefficients in μ to remove the singularity at zero.
// https://dlmf.nist.gov/8.12
function centralGamma(shape: number, mu: number, upper: boolean) {
  const t = shape * deviance(mu)
  const tail = upperRegGamma(0.5, t) / 2
  const normal = mu >= 0 === upper ? tail : 1 - tail
  const c0 =
    -1 / 3 +
    mu *
      (1 / 12 +
        mu *
          (-23 / 540 +
            mu *
              (353 / 12960 +
                mu *
                  (-589 / 30240 +
                    mu * (81083 / 5443200 + mu * (-7783 / 653184 + (mu * 514303) / 52254720))))))
  const c1 = -1 / 540 + mu * (-1 / 288 + mu * (23 / 6048 - (mu * 3733) / 1088640))
  const remainder = (Math.exp(-t) / Math.sqrt(2 * Math.PI * shape)) * (c0 + c1 / shape)
  return upper ? normal + remainder : normal - remainder
}

export function gammaWeight(shape: number, x: number) {
  if (shape >= 10 && Math.abs(x - shape) < 0.5 * shape)
    return Math.exp(
      0.5 * Math.log(shape) -
        LOG_SQRT_2PI -
        correction(shape) -
        shape * deviance((x - shape) / shape),
    )
  return Math.exp(-x + shape * Math.log(x) - gammaln(shape))
}

/**
 * Returns the regularized incomplete gamma function for the selected tail.
 *
 * 根据指定的尾部返回正则化不完全伽马函数的上侧或下侧值。
 */
export function regularizedGamma(shape: number, x: number, tail: 'lower' | 'upper'): number {
  if (x === 0) return tail === 'lower' ? 0 : 1
  if (x === Infinity) return tail === 'lower' ? 1 : 0
  if (shape >= 1e6) {
    const mu = (x - shape) / shape
    if (Math.abs(mu) <= 0.05) return centralGamma(shape, mu, tail === 'upper')
    // The smaller tail is below the range of double precision.
    return Number(mu < 0 === (tail === 'upper'))
  }
  const scale = gammaWeight(shape, x)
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

// Combine adjacent continued-fraction steps. Near x = 1, use y to avoid cancellation.
function betacf(x: number, a: number, b: number, y: number) {
  const tiny = 1e-280
  let c = 1,
    d = x > 0.5 ? (1 - b + (a + b) * y) / (a + 1) : 1 - (x * (a + b)) / (a + 1)
  if (Math.abs(d) < tiny) d = tiny
  let value = 1 / d
  for (let m = 1; m <= 30000; m++) {
    const u = a + 2 * m
    const even = (m * (b - m) * x) / ((u - 1) * u)
    const den = u * (u + 1),
      num = (a + m) * (a + b + m)
    const base =
      x > 0.5 ? (a * (2 * m + 1 - b) + m * (3 * m + 2 - b) + num * y) / den : 1 - (x * num) / den
    const dc = even / c,
      dd = even / d
    const upper = base + dc,
      lower = base + dd
    const ratio = upper / lower
    value *= ratio
    if (Math.abs(ratio - 1) < 2e-15) break
    c = upper / (1 + dc)
    d = lower / (1 + dd)
    if (Math.abs(c) < tiny) c = tiny
    if (Math.abs(d) < tiny) d = tiny
  }
  return value
}

export function ibeta(x: number, a: number, b: number): number {
  if (x <= 0) {
    return 0
  }
  if (x >= 1) {
    return 1
  }

  return betaTail(b, a, (1 - x) / x)
}

function correction(a: number) {
  if (a === 0.5) return (1 - Math.LN2) / 2
  if (a < 10) return gammaln(a) - (a - 0.5) * Math.log(a) + a - LOG_SQRT_2PI
  const t = 1 / (a * a)
  return (
    (1 / 12 +
      t * (-1 / 360 + t * (1 / 1260 + t * (-1 / 1680 + t * (1 / 1188 - (t * 691) / 360360))))) /
    a
  )
}

function logFactor(a: number, b: number) {
  return (
    0.5 * Math.log((a * b) / (a + b)) -
    LOG_SQRT_2PI +
    correction(a + b) -
    correction(a) -
    correction(b)
  )
}

// The upper F tail behaves as K / F^b with K = (b/a)^b / (b B(a,b)).
// Use log K to avoid overflow for large F or t².
export function logFTailConstant(a: number, b: number) {
  return (a + b) * Math.log1p(b / a) + logFactor(a, b) - Math.log(b)
}

// Evaluate x^a y^b / B(a,b), with x = r/(1+r) and y = 1/(1+r), without subtracting large log Γ values.
export function betaWeight(a: number, b: number, r: number) {
  // Near the mean, cancel the linear terms analytically.
  const delta = (b * r - a) / (1 + r)
  const exponent =
    Math.abs(delta) <= 0.5 * Math.min(a, b)
      ? -a * deviance(delta / a) - b * deviance(-delta / b)
      : a * (Math.log1p(b / a) - Math.log1p(1 / r)) + b * (Math.log1p(a / b) - Math.log1p(r))
  return Math.exp(exponent + logFactor(a, b))
}

export function betaTail(a: number, b: number, r: number, w = betaWeight(a, b, r)) {
  if (r === 0) return 1
  if (r === Infinity) return 0
  if (r === 1 && a === b) return 0.5
  return r > (a + 1) / (b + 1)
    ? (w * betacf(1 / (1 + r), b, a, r / (1 + r))) / b
    : 1 - (w * betacf(r / (1 + r), a, b, 1 / (1 + r))) / a
}

// For r = x/(1−x), the upper tail has derivative −betaWeight with respect to log(r).
// Fall back to bisection if Newton steps grow too large or fail to converge.
export function betaCritical(p: number, a: number, b: number, start = a / b) {
  if (p === 0) return Infinity
  let r = start
  for (let i = 0; i < 12; i++) {
    const w = betaWeight(a, b, r)
    const diff = betaTail(a, b, r, w) - p
    const step = diff / w
    if (Math.abs(step) < 4e-15 || Math.abs(diff) < p * 4e-15) return r
    if (!(Math.abs(step) < 4)) break
    r *= Math.exp(step)
  }
  return positiveQuantile(start, (v) => betaTail(a, b, v) > p)
}
