import { tx } from '../../locale.ts'
import { dot, positive, symmetric } from '../matrix.ts'
import { bounded, minimize } from '../optimize.ts'
import type { Design } from './design.ts'
import { profiler, type Profile } from './profile.ts'

function gradient(profile: Profile, x: number[], polish = false) {
  const fit = profile(x, polish, true)
  if (!fit?.score) return
  const { value, score: g } = fit
  return g.every(Number.isFinite) ? { value, gradient: g, fit } : undefined
}

function curvature(profile: Profile, x: number[]) {
  const cols = x.map((v, i) => {
    const h = 1e-4 * Math.max(1, Math.abs(v)),
      trial = x.slice()
    trial[i] = v + h
    const a = gradient(profile, trial)
    trial[i] = v - h
    const b = gradient(profile, trial)
    return a && b ? a.gradient.map((q, j) => (q - b.gradient[j]) / (2 * h)) : []
  })
  return positive(
    symmetric(x.length, (i, j) => (cols[i][j] + cols[j][i]) / 2),
    1e-7,
  )
}

// Likelihoods may round to the same value near convergence. Refine using the score
// only away from variance boundaries and with positive definite curvature.
function refine(profile: Profile, start: number[], random: boolean) {
  const boundary = (x: number[]) => Math.abs(x[0]) < 1e-5 || (random && Math.abs(x[2]) < 1e-5)
  if (boundary(start)) return { x: start, unreliable: true }
  const hessian = curvature(profile, start)
  if (!hessian) return { x: start, unreliable: true }
  let x = start
  let current = gradient(profile, x, true)
  for (let i = 0; current && i < 3; i++) {
    const g = current.gradient
    const delta = hessian.inverse.map((row) => dot(row, g))
    if (delta.every((v, j) => Math.abs(v) <= 4 * Number.EPSILON * (1 + Math.abs(x[j])))) break
    if (delta.some((v, j) => Math.abs(v) > 1e-3 * (1 + Math.abs(x[j])))) break
    const next = x.map((v, j) => v - delta[j])
    if (boundary(next) || next[0] * x[0] <= 0 || (random && next[2] * x[2] <= 0)) break
    const trial = gradient(profile, next, true)
    if (
      !trial ||
      trial.value > current.value + 64 * Number.EPSILON * (1 + Math.abs(current.value)) ||
      dot(trial.gradient, trial.gradient) >= dot(g, g)
    )
      break
    x = next
    current = trial
  }
  return { x, unreliable: false, fit: current?.fit }
}

// Identical group designs separate group means from within-group OLS residuals.
// Fixed slopes then cost only within-group degrees of freedom.
function balancedIntercept({ groups: { order, begin, count }, columns, p, n, reml }: Design) {
  const size = begin[1]
  if (size * count !== n) return
  const y = columns[p]
  let within = 0,
    between = 0,
    withinBlock = 0,
    betweenBlock = 0
  for (let g = 0; g < count; g++) {
    const start = begin[g]
    if (begin[g + 1] - start !== size) return
    let sum = 0
    for (let i = 0; i < size; i++) {
      const k = order[start + i]
      for (let j = 1; j < p; j++) if (columns[j][k] !== columns[j][order[i]]) return
      sum += y[k]
    }
    const mean = sum / size
    betweenBlock += sum * mean
    for (let i = 0; i < size; i++) withinBlock += (y[order[start + i]] - mean) ** 2
    if ((g & 127) === 127 || g + 1 === count) {
      within += withinBlock
      between += betweenBlock
      withinBlock = betweenBlock = 0
    }
  }
  const residual = within / (n - count - (reml ? p - 1 : 0))
  const total = between / (count - Number(reml))
  // Outside the scalar search interval, let the bounded optimizer handle the boundary.
  const ratio = (total / residual - 1) / size
  if (residual > 0 && ratio <= Math.expm1(24)) return Math.sqrt(Math.max(0, ratio))
}

function intercept(profile: Profile) {
  const f = (v: number) => profile([Math.sqrt(Math.expm1(v))])?.value ?? Infinity
  const v = bounded(f, 0, 24)
  return f(0) <= f(v) ? 0 : Math.sqrt(Math.expm1(v))
}

export function estimate(data: Design, initial?: number) {
  const { random, time } = data
  let start: number[]
  const exact = !random && !time ? balancedIntercept(data) : undefined
  // A closed-form fit needs only the final diagnostic projection.
  const profile = profiler(data, exact === undefined)
  if (!random && !time) start = [exact ?? intercept(profile)]
  else {
    const scale = Math.max(0.15, Math.min(initial ?? 1, 5))
    const base = random ? [scale, 0, 0.4] : [scale]
    const starts = time ? [0, 0.65, -0.65].map((q) => [...base, q]) : [base]
    let best: ReturnType<typeof minimize> | undefined
    for (const init of starts) {
      const fit = minimize(init, (v) => gradient(profile, v), {
        iterations: 180,
        tolerance: time ? 5e-8 : 1e-10,
      })
      if (fit.converged && (!best || fit.value < best.value - 1e-12)) best = fit
    }
    if (!best)
      throw new Error(
        tx(
          '混合模型未收敛，请检查量尺或简化随机效应与残差结构',
          'Mixed model failed to converge. Check scales or simplify the random effects and residual structure',
        ),
      )
    start = best.x
  }
  const {
    x,
    unreliable,
    fit: refined,
  } = exact === undefined
    ? refine(profile, start, !!random)
    : { x: start, unreliable: exact < 1e-5, fit: undefined }
  const fit = refined ?? profile(x, true)
  if (!fit)
    throw new Error(
      tx(
        '无法估计混合模型，请检查共线性或组内变异',
        'Mixed model estimation failed. Check collinearity and within-group variation',
      ),
    )
  const sigma2 = fit.sigma2 * data.scale * data.scale
  if (!(sigma2 > 0 && Number.isFinite(sigma2))) {
    throw new RangeError(
      tx(
        '残差方差超出数值范围，请调整因变量单位',
        'Rescale the outcome. Its residual variance is outside the numeric range.',
      ),
    )
  }
  // Transform the Cholesky factor to avoid products and differences of large variances.
  const [a, b = 0, c = 0] = random ? x : [x[0]]
  const shift = random ? random.mean / random.sd : 0
  const u = a - shift * b,
    v = -shift * c
  const interceptVar = sigma2 * (u * u + v * v)
  const slope = random ? (sigma2 / random.sd) * (fit.g11 / random.sd) : NaN
  const covariance = random ? (sigma2 / random.sd) * (u * b + v * c) : NaN
  if (
    !Number.isFinite(interceptVar) ||
    (random && (!Number.isFinite(slope) || !Number.isFinite(covariance)))
  )
    throw new RangeError(
      tx(
        '随机效应方差超出数值范围，请调整变量单位',
        'Rescale the variables. The random effects covariance is outside the numeric range.',
      ),
    )
  const correlation =
    random && interceptVar > 0 && slope > 0
      ? Math.max(-1, Math.min(1, (u * b + v * c) / (Math.hypot(u, v) * Math.hypot(b, c))))
      : NaN
  return { fit, sigma2, interceptVar, slope, covariance, correlation, unreliable }
}
