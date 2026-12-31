import { tx } from '../locale.ts'
import { dot, identity, type Matrix } from './matrix.ts'

interface Objective {
  value: number
  gradient: number[]
}
type Options = {
  lower?: number[]
  upper?: number[]
  tolerance?: number
  iterations?: number
  metric?: Matrix
}

/**
 * Minimize by BFGS with backtracking. Hold parameters at their bounds when descent points outward.
 *
 * 用带回溯线搜索的 BFGS 法求极小值。若下降方向指向可行域外，则固定相应的边界参数。
 */
export function minimize(
  initial: number[],
  evaluate: (x: number[]) => Objective | undefined,
  { lower, upper, tolerance = 1e-8, iterations = 400, metric }: Options = {},
) {
  const clip = (x: number, i: number) =>
    Math.min(upper?.[i] ?? Infinity, Math.max(lower?.[i] ?? -Infinity, x))
  const hasBounds = !!(lower || upper)
  let x = hasBounds ? initial.map(clip) : initial.slice()
  const start = evaluate(x)
  if (!start || !Number.isFinite(start.value))
    throw new Error(
      tx(
        '初始参数无效，请检查模型设定',
        'Invalid starting parameters. Check the model specification',
      ),
    )
  let { value, gradient } = start
  const n = x.length
  let h = metric?.map((row) => row.slice()) ?? identity(n)
  for (let iter = 0; iter < iterations; iter++) {
    const active =
      hasBounds &&
      gradient.map((v, i) => (v > 0 && x[i] === lower?.[i]) || (v < 0 && x[i] === upper?.[i]))
    const g = active ? gradient.map((v, i) => (active[i] ? 0 : v)) : gradient
    if (g.every((v) => Math.abs(v) <= tolerance)) return { x, value, gradient, converged: true }
    const direction = h.map((row, i) => (active && active[i] ? 0 : -dot(row, g)))
    let trial: Objective | undefined
    let next = x,
      s = x
    for (let reset = 0; reset < 2 && !trial; reset++) {
      if (reset) h = identity(n)
      const d = reset ? g.map((v) => -v) : direction
      for (let t = 1; t > 1e-14; t *= 0.5) {
        next = hasBounds ? x.map((v, i) => clip(v + t * d[i], i)) : x.map((v, i) => v + t * d[i])
        s = next.map((v, i) => v - x[i])
        const slope = dot(gradient, s)
        if (!(slope < 0)) continue
        const test = evaluate(next)
        if (
          test &&
          test.value <= value + 1e-4 * slope + 2 * Number.EPSILON * (1 + Math.abs(value))
        ) {
          trial = test
          break
        }
      }
    }
    if (!trial) break
    const y = trial.gradient.map((v, i) => v - gradient[i])
    const ys = dot(y, s)
    if (ys > 1e-14 * Math.sqrt(dot(s, s) * dot(y, y))) {
      const hy = h.map((row) => dot(row, y))
      const factor = (1 + dot(y, hy) / ys) / ys
      for (let i = 0; i < n; i++)
        for (let j = 0; j <= i; j++)
          h[i][j] = h[j][i] = h[i][j] + factor * s[i] * s[j] - (s[i] * hy[j] + hy[i] * s[j]) / ys
    }
    x = next
    value = trial.value
    gradient = trial.gradient
    if (s.every((v, i) => Math.abs(v) <= 2e-14 * (1 + Math.abs(x[i])))) break
  }
  return {
    x,
    value,
    gradient,
    converged: gradient.every(
      (v, i) => Math.abs(clip(x[i] - v, i) - x[i]) <= Math.max(tolerance * 10, 1e-7),
    ),
  }
}

/**
 * Find a minimizer on a bounded interval using Brent’s method.
 *
 * 用 Brent 法在有界区间内求极小值点。
 */
export function bounded(f: (x: number) => number, low: number, high: number, tolerance = 1e-9) {
  const split = (3 - Math.sqrt(5)) / 2
  let x = low + split * (high - low),
    w = x,
    v = x
  let fx = f(x),
    fw = fx,
    fv = fx
  let step = 0,
    span = 0
  for (let it = 0; it < 128; it++) {
    const mid = (low + high) / 2
    const eps = Math.sqrt(Number.EPSILON) * Math.abs(x) + tolerance / 3
    if (Math.abs(x - mid) + (high - low) / 2 <= 2 * eps) break
    let interpolation = false
    if (Math.abs(span) > eps) {
      const a = (x - w) * (fx - fv),
        b = (x - v) * (fx - fw)
      const offset = ((x - w) * a - (x - v) * b) / (2 * (b - a))
      if (Math.abs(offset) < Math.abs(span) / 2 && x + offset > low && x + offset < high) {
        span = step
        step =
          Math.min(high - x - offset, x + offset - low) < 2 * eps ? (mid >= x ? eps : -eps) : offset
        interpolation = true
      }
    }
    if (!interpolation) {
      span = (x < mid ? high : low) - x
      step = split * span
    }
    const u = x + (step < 0 ? -1 : 1) * Math.max(Math.abs(step), eps),
      fu = f(u)
    if (fu <= fx) {
      if (u < x) high = x
      else low = x
      v = w
      fv = fw
      w = x
      fw = fx
      x = u
      fx = fu
    } else {
      if (u < x) low = u
      else high = u
      if (fu <= fw || w === x) {
        v = w
        fv = fw
        w = u
        fw = fu
      } else if (fu <= fv || v === x || v === w) {
        v = u
        fv = fu
      }
    }
  }
  return x
}
