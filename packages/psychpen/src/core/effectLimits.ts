import { mixture } from './distribution/noncentral.ts'
import { mixture as integrateScale } from './distribution/range.ts'
import { betaWeight, regularizedGamma } from './distribution/utils.ts'
import { p2z, z2p } from './distribution/z.ts'

// Evaluate Γ(df/2) / [√(df/2) Γ((df−1)/2)] via the beta density at its weighted center.
// Subtracting log-gamma values directly loses most of the correction at large df.
export function hedgesCorrection(df: number) {
  const a = (df - 1) / 2
  return Math.sqrt(2 * Math.PI) * betaWeight(a, 0.5, df - 1) * Math.exp(-a * Math.log1p(-1 / df))
}

// Solve in signed t noncentrality, or the square root of F noncentrality.
// Cap the Poisson expansion so an extreme input cannot monopolize the caller.
const maxRoot = 4096

function solve(
  survival: (x: number) => number,
  target: number,
  start: number,
  allowNegative: boolean,
) {
  const base = survival(0)
  if (base === target) return 0
  const negative = base > target
  if (negative && !allowNegative) return 0
  let lo = 0,
    hi = Math.min(maxRoot, Math.max(1, start))
  const below = (x: number) => (negative ? survival(-x) > target : survival(x) < target)
  while (below(hi)) {
    if (hi === maxRoot) return NaN
    lo = hi
    hi = Math.min(maxRoot, 2 * hi)
  }
  for (let i = 0; i < 64; i++) {
    const mid = lo + (hi - lo) / 2
    if (mid === lo || mid === hi) break
    if (below(mid)) lo = mid
    else hi = mid
  }
  const root = negative ? -hi : hi
  return Math.abs(survival(root) - target) <= Math.abs(target) * 1e-9 ? root : NaN
}

export function effectLimits(
  statistic: number,
  df1: number | undefined,
  df2: number,
  alpha: number,
): [number, number] | undefined {
  const t = df1 === undefined
  const tail = alpha / 2
  const start = t ? Math.abs(statistic) : Math.sqrt(statistic * df1)
  if (!Number.isFinite(start) || 1 - tail === 1) return
  const ratio = t ? (start * start) / df2 : statistic * (df1 / df2)
  if (ratio === 0) return t ? [p2z(tail), -p2z(tail)] : undefined
  if (!Number.isFinite(ratio)) return
  const cutoff = tail * 1e-16
  let shift = 0
  let negativeTail: ((q: number) => number) | undefined
  function probability(root: number, lower: boolean) {
    // Opposite signs make the two Poisson series cancel. For small target
    // probabilities integrate the conditional normal tail over the sample SD.
    if (root < 0 && tail < 0.005) {
      shift = root
      negativeTail ??= integrateScale(4, df2, (q) => {
        const z = shift - q / Math.SQRT2
        return z < -38 ? 0 : Math.exp((q * q) / 4) * z2p(z)
      })
      return negativeTail(Math.SQRT2 * start)
    }
    const u = (root * root) / 2
    const even = mixture((df1 ?? 1) / 2, df2 / 2, ratio, u, 0, lower, cutoff)
    if (!t) return even
    const odd =
      mixture(1, df2 / 2, ratio, u, 0.5, lower, cutoff) * regularizedGamma(0.5, u, 'lower')
    // The odd terms sum to erf(|δ|/√2), leaving erfc(|δ|/√2) in the lower tail.
    if (lower) return (even + odd + regularizedGamma(0.5, u, 'upper')) / 2
    return (even + Math.sign(root) * odd) / 2
  }
  if (!t && probability(0, true) < tail) return
  const upper = solve((x) => -probability(x, true), -tail, start, false)
  if (!Number.isFinite(upper)) return
  const lower = solve((x) => probability(x, false), tail, start, t)
  if (!Number.isFinite(lower) || lower > upper) return
  if (!t) return [lower * lower, upper * upper]
  return statistic < 0 ? [-upper, -lower] : [lower, upper]
}
