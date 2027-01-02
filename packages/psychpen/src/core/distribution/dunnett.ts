import { tx } from '../../locale.ts'
import { mixture, quadrature } from './range.ts'
import { p2t, t2p } from './t.ts'
import { z2p } from './z.ts'

const { nodes, weights } = quadrature(24)
const density = 1 / Math.sqrt(2 * Math.PI)

// Evaluate Φ(−z) on short intervals using the normal density's derivative recurrence.
// The table is shared across all evaluations of a family's critical value and p-values.
const table = new Float64Array(10 * 641)
function upper(z: number): number {
  if (z < 0) return 1 - upper(-z)
  if (z > 10) return z > 39 ? 0 : Math.exp(-0.5 * z * z) * mills(z)
  const i = Math.round(z * 64)
  const x = i / 64
  const base = 10 * i
  if (!table[base]) {
    table[base] = z2p(-x)
    table[base + 1] = -density * Math.exp(-0.5 * x * x)
    for (let j = 1; j < 9; j++)
      table[base + j + 1] = (-x * table[base + j] - ((j - 1) / j) * table[base + j - 1]) / (j + 1)
  }
  let value = table[base + 9]
  for (let j = 8; j >= 0; j--) value = (z - x) * value + table[base + j]
  return value
}

function mills(z: number) {
  let rest = 0
  for (let j = 12; j >= 1; j--) rest = j / (z + rest)
  return density / (z + rest)
}

// Conditional on the control normal x, each comparison has independent residual noise.
// Integrate both tails together, factoring out exp(−r²/2) before mixing over the pooled SD.
function normalMaximum(sizes: number[], control: number, central = false) {
  const counts = new Map<number, number>()
  for (const n of sizes) counts.set(n, (counts.get(n) ?? 0) + 1)
  const terms = Array.from(counts, ([n, count]) => {
    const a = Math.sqrt(n / control)
    const h = Math.sqrt(1 + n / control)
    return { a, h, offset: 1 / (h + a), count }
  })
  const width = 2 / Math.max(1, ...terms.map(({ a }) => a))
  function integrand(x: number, r: number) {
    if (central) {
      let inside = Math.exp(-0.5 * x * x)
      for (const { a, offset, count } of terms) {
        const mass = upper((x - r) * a - r * offset) - upper((x + r) * a + r * offset)
        inside *= Math.max(0, mass) ** count
      }
      return inside
    }
    const scale = Math.exp(0.5 * (r - x) * (r + x))
    let union = 0
    for (const { a, h, offset, count } of terms) {
      const z = (r - x) * a + r * offset
      if (z > r + 10) continue
      const other = (r + x) * a + r * offset
      // The two exponents combine into a square, retaining tails below double range.
      if (scale > 1e100) {
        union +=
          count *
          (mills(z) * Math.exp(-0.5 * (h * x - a * r) ** 2) +
            mills(other) * Math.exp(-0.5 * (h * x + a * r) ** 2))
      } else {
        const p = upper(z) + (other > r + 10 ? 0 : upper(other))
        const tail = count === 1 ? p : -Math.expm1(count * Math.log1p(-Math.min(1, p)))
        union += (1 - union) * tail
        if (union >= 1) break
      }
    }
    return scale > 1e100 ? union : union * scale
  }
  return (q: number) => {
    const r = q / Math.SQRT2
    let total = 0
    // Very large treatment groups make a sharp transition at x ≈ r. Refine locally.
    for (const sign of [-1, 1]) {
      const end = sign === -1 ? r : 9
      let start = 0
      while (start < end) {
        const step = Math.min(2.5, width + start, end - start)
        for (let i = 0; i < nodes.length; i++) {
          const x = r + sign * (start + (step * (1 + nodes[i])) / 2)
          total += weights[i] * step * integrand(x, r)
        }
        start += step
      }
    }
    return density * total
  }
}

// The shared denominator induces a multivariate t distribution. The range integrator
// factors out exp(−q²/4), so q = √2 |t| gives the required Gaussian decay.
export function dunnett(sizes: number[], control: number, df: number, confidence: number) {
  const alpha = 1 - confidence
  const n = sizes[control]
  const others = sizes.filter((_, i) => i !== control)
  if (others.length === 1) return { p: (t: number) => t2p(t, df), critical: p2t(alpha, df) }
  const tail = mixture(sizes.length, df, normalMaximum(others, n))
  function p(t: number) {
    return t === 0 ? 1 : Math.min(1, tail(Math.SQRT2 * Math.abs(t)))
  }
  // At low coverage, invert the central probability directly to avoid cancellation.
  const center =
    confidence < 0.05 ? mixture(sizes.length, df, normalMaximum(others, n, true), false) : undefined
  function residual(t: number) {
    return center
      ? Math.log(confidence) - Math.log(Math.max(Number.MIN_VALUE, center(Math.SQRT2 * t)))
      : Math.log(p(t) / alpha)
  }
  // The unadjusted and Bonferroni cutoffs bracket the exact two-sided critical value.
  let low = p2t(alpha, df),
    high = p2t(alpha / others.length, df)
  let x = low,
    fx = residual(x),
    y = high
  for (let i = 0; i < 64; i++) {
    const fy = residual(y)
    if (Math.abs(fy) <= 2e-14 || high - low <= 2e-14 * y) return { p, critical: y }
    if (fy > 0) low = y
    else high = y
    const next = y - (fy * (y - x)) / (fy - fx)
    x = y
    fx = fy
    y = next > low && next < high ? next : (low + high) / 2
  }
  throw new Error(tx('Dunnett 临界值计算未收敛', 'The Dunnett critical value did not converge'))
}
