import { tx } from '../../locale.ts'
import { choice, columns } from '../../validation.ts'
import { max, min } from '../base.ts'
import { p2t } from '../distribution/index.ts'

/**
 * Trend line fitted by `fitTrend`. The `'polynomial'` option fits a quadratic curve.
 *
 * `fitTrend` 拟合的趋势线类型。`'polynomial'` 表示二次曲线。
 */
export type Trend = 'linear' | 'logarithmic' | 'exponential' | 'polynomial'

function origin(values: number[]) {
  const low = min(values),
    high = max(values)
  return low !== high && Math.abs(low) > 32 * (high - low) ? low : 0
}

const singular = () =>
  new RangeError(
    tx('无法拟合，请检查横轴是否有足够的不同取值。', 'The fit requires more distinct X values.'),
  )

/**
 * Fit a trend to paired observations.
 *
 * 对成对观测值拟合趋势线。
 *
 * @param x - Predictor values, positive for logarithmic fits. Supply at least two distinct
 * values, or three for a quadratic fit.
 *
 * 自变量取值。对数拟合要求 X 为正数。X 至少需要两个不同取值，二次拟合至少需要三个。
 *
 * @param y - Responses paired with `x`. Exponential fits require positive Y.
 *
 * 与 `x` 一一对应的因变量值。指数拟合要求 Y 为正数。
 *
 * @param method - Linear (default), quadratic (`'polynomial'`), logarithmic or exponential.
 * An exponential fit uses Y-weighted least squares on log Y.
 *
 * 直线（默认）、二次曲线（`'polynomial'`）、对数曲线或指数曲线。指数拟合对 log Y 做加权最小二乘回归，权重为 Y。
 *
 * @returns Coefficients, origins `x0` and `y0` and a `predict` function on the original scale.
 * Only linear fits with at least three observations give pointwise 95% confidence intervals
 * for the mean response via `interval`.
 *
 * 返回系数、坐标原点 `x0`、`y0` 和原量尺上的预测函数 `predict`。
 * 仅在线性拟合且至少有三个观测值时，`interval` 才返回条件均值的逐点 95% 置信区间。
 */
export function fitTrend(x: number[], y: number[], method: Trend = 'linear') {
  choice(method, ['linear', 'logarithmic', 'exponential', 'polynomial'])
  const quad = method === 'polynomial',
    exp = method === 'exponential',
    log = method === 'logarithmic'
  const n = columns([x, y], 2, quad ? 3 : 2)
  if (log && min(x) <= 0)
    throw new RangeError(tx('对数回归要求 X 为正数', 'Logarithmic regression requires positive X.'))
  if (exp && min(y) <= 0)
    throw new RangeError(tx('指数回归要求 Y 为正数', 'Exponential regression requires positive Y.'))
  const x0 = origin(x),
    y0 = exp ? 0 : origin(y)
  const transform = (v: number) => (log ? (x0 ? Math.log1p((v - x0) / x0) : Math.log(v)) : v - x0)
  const u = x.map(transform)
  const scale = Math.max(Math.abs(min(u)), Math.abs(max(u))) || 1
  const maxWeight = exp ? max(y) : 1
  const weights = y.map((v) => (exp ? v / maxWeight : 1))
  const response = y.map((v) => (exp ? Math.log(v) : v - y0))
  let sw = 0,
    sx = 0,
    sy = 0
  for (let i = 0; i < n; i++) {
    u[i] /= scale
    sw += weights[i]
    sx += u[i] * weights[i]
    sy += response[i] * weights[i]
  }
  const mx = sx / sw,
    my = sy / sw
  let xx = 0,
    xy = 0,
    cube = 0
  for (let i = 0; i < n; i++) {
    const d = u[i] - mx
    xx += weights[i] * d * d
    xy += weights[i] * d * (response[i] - my)
    if (quad) cube += d * d * d
  }
  if (!(xx > 0)) throw singular()
  const slope = xy / xx
  // Orthogonalize the quadratic term against the constant and linear terms.
  const bend = cube / xx
  let curvature = 0
  if (quad) {
    let zz = 0,
      zy = 0
    if (new Set(x).size < 3) throw singular()
    for (let i = 0; i < n; i++) {
      const d = u[i] - mx
      const z = d * d - xx / sw - bend * d
      zz += z * z
      zy += z * (response[i] - my - slope * d)
    }
    if (!(zz > 0)) throw singular()
    curvature = zy / zz
  }
  const b = slope - bend * curvature
  const a = my - (curvature * xx) / sw
  const intercept = a - mx * (b - mx * curvature)
  const coefficients = [
    exp ? Math.exp(intercept) : intercept,
    (b - 2 * mx * curvature) / scale,
    curvature / scale / scale,
  ]
  /**
   * Predict the response on its original scale.
   *
   * 预测原量尺上的响应值。
   *
   * @param value - Predictor value on the original scale. Logarithmic fits require a positive value.
   *
   * 原量尺上的自变量取值。对数拟合要求该值大于零。
   */
  const predict = (value: number) => {
    const d = transform(value) / scale - mx
    const result = a + d * (b + d * curvature)
    return exp ? Math.exp(result) : y0 + result
  }
  if (coefficients.some((v) => !Number.isFinite(v)) || x.some((v) => !Number.isFinite(predict(v))))
    throw singular()
  const residual =
    method === 'linear' && n > 2
      ? Math.sqrt(
          response.reduce((sum, v, i) => sum + (v - a - b * (u[i] - mx)) ** 2, 0) / (n - 2),
        ) * p2t(0.05, n - 2)
      : undefined
  /**
   * Return a pointwise 95% interval for the mean response, or `undefined` unless the fit is linear with at least three points.
   *
   * 返回平均响应的逐点 95% 置信区间。非线性拟合或观测不足三个时返回 `undefined`。
   *
   * @param value - Predictor value at which to estimate the mean response.
   *
   * 估计平均响应时指定的自变量取值。
   */
  const interval = (value: number) => {
    if (residual === undefined) return undefined
    const margin = residual * Math.sqrt(1 / n + (transform(value) / scale - mx) ** 2 / xx)
    const center = predict(value)
    return [center - margin, center + margin] as const
  }
  return { x0, y0, coefficients, predict, interval }
}
