import { tx } from '../../locale.ts'
import { positive, symmetric } from '../matrix.ts'
import { bounded, minimize } from '../optimize.ts'
import type { Design } from './design.ts'
import { profiler, type Profile } from './profile.ts'

function gradient(profile: Profile, x: number[]) {
  const fit = profile(x, false, true)
  if (!fit?.score) return
  const { value, score: g } = fit
  // 只有 AR(1) 的相关参数需要重新白化后做中心差分。
  if (g.length < x.length) {
    const i = g.length,
      v = x[i]
    const h = 1e-5 * Math.max(1, Math.abs(v)),
      trial = x.slice()
    trial[i] = v + h
    const plus = profile(trial)?.value
    trial[i] = v - h
    const minus = profile(trial)?.value
    if (plus === undefined || minus === undefined) return
    g.push((plus - minus) / (2 * h))
  }
  return g.every(Number.isFinite) ? { value, gradient: g } : undefined
}

// 剖面曲率退化时保留边界拟合，同时标明方差参数的不确定性。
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

function intercept(profile: Profile) {
  const f = (v: number) => profile([Math.sqrt(Math.expm1(v))])?.value ?? Infinity
  const v = bounded(f, 0, 24)
  return f(0) <= f(v) ? 0 : Math.sqrt(Math.expm1(v))
}

export function estimate(data: Design, initial?: number) {
  const { random, time } = data
  const profile = profiler(data)
  let x: number[]
  if (!random && !time) x = [intercept(profile)]
  else {
    const scale = Math.max(0.15, Math.min(initial ?? 1, 5))
    const start = random ? [scale, 0, 0.4] : [scale]
    const starts = time ? [0, 0.65, -0.65].map((q) => [...start, q]) : [start]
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
    x = best.x
  }
  const fit = profile(x, true)
  if (!fit)
    throw new Error(
      tx(
        '无法估计混合模型，请检查共线性或组内变异',
        'Mixed model estimation failed. Check collinearity and within-group variation',
      ),
    )
  const unreliable =
    Math.abs(x[0]) < 1e-5 || !!(random && Math.abs(x[2]) < 1e-5) || !curvature(profile, x)
  const sigma2 = fit.sigma2 * data.scale * data.scale
  if (!(sigma2 > 0 && Number.isFinite(sigma2))) {
    throw new RangeError(
      tx(
        '残差方差超出数值范围，请调整因变量单位',
        'Rescale the outcome. Its residual variance is outside the numeric range.',
      ),
    )
  }
  // 在 Cholesky 因子上还原随机截距和斜率，避免两个大方差相乘或相减。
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
