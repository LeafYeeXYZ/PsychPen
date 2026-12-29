import { c2p } from '../distribution/c.ts'
import { gammaln, regularizedGamma } from '../distribution/utils.ts'

// Start at the Poisson mode to keep the largest mixture weight at one.
// Adjacent gamma CDF differences also give the derivative with respect to noncentrality.
function chiProbability(x: number, df: number, ncp: number) {
  if (!(x > 0)) return { probability: 0, slope: 0 }
  const rate = ncp / 2,
    mid = Math.floor(rate),
    t = x / 2,
    a = mid + df / 2
  const origin = regularizedGamma(a, t, 'lower')
  const first = Math.exp(a * Math.log(t) - t - gammaln(a + 1))
  if (!rate) return { probability: origin, slope: -0.5 * first }
  let derivative = first
  let mass = 1,
    probability = origin,
    term = first,
    p = origin,
    weight = 1
  for (let j = 1; j <= mid; j++) {
    weight *= (mid - j + 1) / rate
    if (weight < 1e-16) break
    term *= (a - j + 1) / t
    derivative += weight * term
    p = Math.min(1, p + term)
    probability += p * weight
    mass += weight
  }
  p = origin
  term = first
  weight = 1
  for (let j = 1; j < 1_000_000; j++) {
    weight *= rate / (mid + j)
    if (weight < 1e-16) break
    p = Math.max(0, p - term)
    term *= t / (a + j)
    derivative += weight * term
    probability += p * weight
    mass += weight
  }
  return { probability: probability / mass, slope: (-0.5 * derivative) / mass }
}

function interval(x: number, df: number, groups: number, n: number, point: number) {
  if (!(df > 0 && x >= 0 && Number.isFinite(x))) return [NaN, NaN]
  if (df < 1) return point === 0 ? [0, 0] : [NaN, NaN]
  const atZero = chiProbability(x, df, 0).probability
  const limit = (target: number) => {
    if (atZero <= target) return 0
    let low = 0,
      high = Math.max(10, x - df + 12 * Math.sqrt(2 * (df + 2 * x)))
    let lambda = Math.max(x - df, 1)
    for (let i = 0; i < 64; i++) {
      const { probability, slope } = chiProbability(x, df, lambda)
      const gap = probability - target
      if (gap > 0) low = lambda
      else high = lambda
      const next = lambda - gap / slope
      if (Math.abs(next - lambda) <= 4 * Number.EPSILON * lambda)
        return Math.sqrt((lambda * groups) / (n * df))
      if (high - low <= 4 * Number.EPSILON * high) break
      lambda = i < 14 && next > low && next < high ? next : (low + high) / 2
    }
    return Math.sqrt((((low + high) / 2) * groups) / (n * df))
  }
  const a = limit(0.95),
    b = limit(0.05)
  return a <= point && point <= b ? [a, b] : [NaN, NaN]
}

export type TestStatistic = {
  chi: number
  df: number
  raw: number
  scale: number
}
export function measures(
  test: TestStatistic,
  baseline: TestStatistic,
  n: number,
  groups: number,
  srmr: number,
  ll: number,
  k: number,
  ordinal = false,
) {
  const { chi, df } = test
  const excess = Math.max(0, chi - df)
  const denominator = Math.max(excess, baseline.chi - baseline.df)
  const cfi = denominator === 0 ? 1 : 1 - excess / denominator
  const den = (baseline.chi - baseline.df) * df
  const tli = df > 0 && den !== 0 ? 1 - ((chi - df) * baseline.df) / den : 1
  // Match lavaan's scaled RMSEA intervals. Invert raw χ² with tr(UΓ) for MLR
  // and the scaled, shifted χ² with model degrees of freedom for WLSMV.
  const rmseaN = ordinal ? n - groups : n
  const intervalChi = ordinal ? chi : test.raw
  const intervalDf = ordinal ? df : df * test.scale
  const rmsea = df > 0 ? Math.sqrt((excess * groups) / (df * rmseaN)) : 0
  return [
    chi,
    df,
    df > 0 && chi >= 0 ? c2p(chi, df) : NaN,
    cfi,
    tli,
    rmsea,
    ...interval(intervalChi, intervalDf, groups, rmseaN, rmsea),
    srmr,
    -2 * ll + 2 * k,
    -2 * ll + Math.log(n) * k,
  ]
}
export function likelihoodDifference(first: TestStatistic, next: TestStatistic) {
  const df = next.df - first.df
  if (!(df > 0)) return [NaN, df, NaN]
  const weight = (next.scale * next.df - first.scale * first.df) / df
  const delta = weight > 0 ? Math.max(0, (next.raw - first.raw) / weight) : NaN
  return [delta, df, delta >= 0 ? c2p(delta, df) : NaN]
}
