import { logitKernel } from '../kernels.ts'
import { product, project, solveUpper, type Checkpoint } from '../qr.ts'
import { wasm } from '../wasm.ts'
import { coefficientTest, design, likelihood, rankError, sigmoid, unstable } from './logitBase.ts'

// Use XᵀWX = RᵀR to recover the weighted QR solution. Near collinearity,
// switch to direct QR to avoid amplifying roundoff in the normal equations.
function factorColumn(
  matrix: Float64Array[],
  factor: Float64Array[],
  rhs: Float64Array,
  j: number,
  dots?: Float64Array,
) {
  const x = matrix[j],
    out = factor[j]
  let value = dots ? dots[0] : product(x, matrix[factor.length], 0)
  for (let k = 0; k <= j; k++) {
    const dot = dots ? dots[k + 1] : product(x, matrix[k], 0)
    let residual = dot
    for (let i = 0; i < k; i++) residual -= out[i] * factor[k][i]
    if (j === k) {
      if (!(residual > 1e-3 * dot)) return false
      out[j] = Math.sqrt(residual)
    } else {
      out[k] = residual / factor[k][k]
      value -= out[k] * rhs[k]
    }
  }
  rhs[j] = value / out[j]
  return true
}

/**
 * Fit a binary logistic model with events coded as 1 and controls as 0.
 * Supply quantitative predictors first, then dummy variables, without an intercept.
 * Set `numeric` to the number of quantitative predictors.
 * `prediction.prob` gives the event probability and 95% confidence limits at the predictor means
 * with all dummy variables set to zero. The fit awaits `pause` periodically.
 *
 * 拟合二元逻辑回归，事件记为 1，对照记为 0。先传入数值预测变量，再传入哑变量，省略截距列。
 * 用 `numeric` 指定数值预测变量的列数。
 * 数值预测变量取均值、哑变量均取零时，`prediction.prob` 依次给出事件概率及其 95% 置信区间上下限。
 * 拟合过程中会定期调用 `pause` 并等待其完成。
 */
export async function binaryLogit(
  y: number[],
  predictors: number[][],
  numeric: number,
  pause: Checkpoint,
) {
  const n = y.length
  const p = predictors.length + 1
  const { columns, offsets, scales } = await design(predictors, pause)
  const events = y.reduce((s, v) => s + v, 0)
  // The response precedes the weighted columns so each batch includes its right-hand side.
  const w =
    p >= 4 && n * p * p >= 100_000
      ? wasm(logitKernel, (n + 1) * (p + 1) * 8, 'logitProducts')
      : undefined
  const matrix = Array.from({ length: p + 1 }, (_, j) =>
    w
      ? new Float64Array(w.memory.buffer, w.base + (j === p ? 0 : j + 1) * n * 8, n)
      : new Float64Array(n),
  )
  const dots = w && new Float64Array(w.memory.buffer, w.base + n * (p + 1) * 8, p + 1)
  const response = matrix[p]
  const factor = Array.from({ length: p }, () => new Float64Array(p))
  const rhs = new Float64Array(p)
  const weights = matrix[0]
  const batch = Math.max(1, Math.floor(3e5 / (n * p)))
  let useQR = false
  const eta = new Float64Array(n)
  const b = new Float64Array(p)
  // Starting probabilities of 0.25 and 0.75 give equal weights in the first iteration.
  weights.fill(1)
  const initial = Math.log(3) + 4 / 3
  for (let i = 0; i < n; i++) response[i] = (2 * y[i] - 1) * initial
  for (let step = 0; step < 25; step++) {
    for (let j = 0; j < p; j++) {
      if (j % batch === 0) await pause()
      if (j > 0) {
        const x = columns[j - 1],
          out = matrix[j]
        for (let i = 0; i < n; i++) out[i] = weights[i] * x[i]
      }
      if (!useQR) {
        if (w && dots) w.logitProducts(w.base, dots.byteOffset, n, j)
        useQR = !factorColumn(matrix, factor, rhs, j, dots)
      }
    }
    if (useQR && !(await project(matrix, p, pause)))
      throw new Error(step ? unstable() : rankError())
    const upper = useQR ? matrix : factor
    const delta = solveUpper(upper, useQR ? response : rhs, p)
    for (let j = 0; j < p; j++) b[j] += delta[j]
    response.fill(delta[0])
    for (let j = 1; j < p; j++) {
      const x = columns[j - 1],
        slope = delta[j]
      for (let i = 0; i < n; i++) response[i] += slope * x[i]
    }
    // Deviance can stabilize before the weights used for standard errors, so check each logit.
    let maxStep = 0
    for (let i = 0; i < n; i++) {
      maxStep = Math.max(maxStep, Math.abs(response[i]))
      eta[i] += response[i]
    }
    if (!Number.isFinite(maxStep)) throw new Error(unstable())
    if (!step || maxStep > 1e-13) {
      // Evaluate (y − π) / √w directly to avoid cancellation near π = 1.
      for (let i = 0; i < n; i++) {
        const sign = 2 * y[i] - 1
        const t = Math.exp(-0.5 * sign * eta[i])
        weights[i] = t / (1 + t * t)
        response[i] = sign * t
      }
      continue
    }
    let deviance = 0,
      correction = 0
    const counts = [
      [0, 0],
      [0, 0],
    ]
    for (let i = 0; i < n; i++) {
      if (Math.abs(eta[i]) > Math.log(1e10 - 1)) throw new Error(unstable())
      const z = y[i] ? -eta[i] : eta[i]
      const term = 2 * (Math.max(0, z) + Math.log1p(Math.exp(-Math.abs(z)))) - correction
      const next = deviance + term
      correction = next - deviance - term
      deviance = next
      // Count ties at 0.5 as events even if QR rounding shifts the logit just below zero.
      counts[y[i]][Number(eta[i] >= -32 * Number.EPSILON)]++
    }
    // At the prediction point, numeric predictors are at their means and indicators are zero.
    function transform(values: Float64Array, skip: number) {
      let value = values[0]
      for (let j = skip; j < p - 1; j++) value -= values[j + 1] * offsets[j]
      return value
    }
    const variance = new Float64Array(p)
    let predictionVariance = 0
    for (let j = 0; j < p; j++) {
      const unit = new Float64Array(p)
      unit[j] = 1
      const v = solveUpper(upper, unit, p)
      variance[0] += transform(v, 0) ** 2
      predictionVariance += transform(v, numeric) ** 2
      for (let k = 1; k <= j; k++) variance[k] += v[k] ** 2
    }
    const test = [coefficientTest(1, transform(b, 0), Math.sqrt(variance[0]))]
    for (let j = 1; j < p; j++)
      test.push(coefficientTest(1, b[j] / scales[j - 1], Math.sqrt(variance[j]) / scales[j - 1]))
    const z = transform(b, numeric),
      half = 1.959963984540054 * Math.sqrt(predictionVariance)
    return {
      test,
      likelihood: likelihood([n - events, events], deviance, p),
      prediction: { counts, prob: [sigmoid(z), sigmoid(z - half), sigmoid(z + half)] },
    }
  }
  throw new Error(unstable())
}
