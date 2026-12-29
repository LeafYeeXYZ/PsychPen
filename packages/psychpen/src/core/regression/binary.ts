import { product, project, solveUpper, type Checkpoint } from '../qr.ts'
import { coefficientTest, design, likelihood, rankError, sigmoid, unstable } from './logitBase.ts'

// XᵀWX = RᵀR，前代求出与加权 QR 相同的右端项。
// 若列接近线性相关，直接对原加权设计做 QR，避免正规方程放大舍入误差。
function factorColumn(
  matrix: Float64Array[],
  factor: Float64Array[],
  rhs: Float64Array,
  j: number,
) {
  const x = matrix[j],
    out = factor[j]
  let value = product(x, matrix[factor.length], 0)
  for (let k = 0; k <= j; k++) {
    const dot = product(x, matrix[k], 0)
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
  const matrix = Array.from({ length: p + 1 }, () => new Float64Array(n))
  const response = matrix[p]
  const factor = Array.from({ length: p }, () => new Float64Array(p))
  const rhs = new Float64Array(p)
  const weights = matrix[0]
  const batch = Math.max(1, Math.floor(3e5 / (n * p)))
  let useQR = false
  const eta = new Float64Array(n)
  const b = new Float64Array(p)
  // 以二项初值 0.25、0.75 的工作响应开始，首轮权重相同。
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
      useQR ||= !factorColumn(matrix, factor, rhs, j)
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
    // 离差先于系数趋稳。限制每条记录的 logit 变化，使估计标准误的工作权重也收敛到最终值。
    let maxStep = 0
    for (let i = 0; i < n; i++) {
      maxStep = Math.max(maxStep, Math.abs(response[i]))
      eta[i] += response[i]
    }
    if (!Number.isFinite(maxStep)) throw new Error(unstable())
    if (!step || maxStep > 1e-13) {
      // 直接求 (y − π) / √w，避免 π 接近 1 时相减丢失精度。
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
      // 数学上恰为 0.5 时按事件计数，避免 QR 的舍入误差使整组翻转。
      counts[y[i]][Number(eta[i] >= -32 * Number.EPSILON)]++
    }
    // 数值变量固定在样本均值，虚拟变量取零。对系数和该预测点使用相同的线性变换。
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
