import { project, solveUpper, type Checkpoint } from '../qr.ts'
import { coefficientTest, design, likelihood, rankError, sigmoid, unstable } from './logitBase.ts'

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
  // 与 glm.fit 的二项初值、相对离差收敛标准及最后一轮工作权重对齐。
  const eta = new Float64Array(n),
    probabilities = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    eta[i] = (2 * y[i] - 1) * Math.log(3)
    probabilities[i] = y[i] ? 0.75 : 0.25
  }
  let previous = -2 * n * Math.log(0.75)
  for (let step = 0; step < 25; step++) {
    for (let i = 0; i < n; i++) {
      const prob = probabilities[i]
      const w = Math.sqrt(prob * (1 - prob))
      if (!(w > 0)) throw new Error(unstable())
      matrix[0][i] = w
      response[i] = eta[i] * w + (y[i] - prob) / w
    }
    for (let j = 1; j < p; j++) {
      const x = columns[j - 1],
        out = matrix[j]
      for (let i = 0; i < n; i++) out[i] = matrix[0][i] * x[i]
    }
    if (!(await project(matrix, p, pause))) throw new Error(step ? unstable() : rankError())
    const b = solveUpper(matrix, response, p)
    response.fill(b[0])
    for (let j = 1; j < p; j++) {
      const x = columns[j - 1],
        slope = b[j]
      for (let i = 0; i < n; i++) response[i] += slope * x[i]
    }
    let maxStep = 0,
      deviance = 0,
      correction = 0
    for (let i = 0; i < n; i++) {
      maxStep = Math.max(maxStep, Math.abs(response[i] - eta[i]))
      eta[i] = response[i]
      const z = y[i] ? -eta[i] : eta[i]
      const t = Math.exp(-Math.abs(z))
      probabilities[i] = sigmoid(eta[i], t)
      const term = 2 * (Math.max(0, z) + Math.log1p(t)) - correction
      const next = deviance + term
      correction = next - deviance - term
      deviance = next
    }
    if (!Number.isFinite(deviance)) throw new Error(unstable())
    // 准完全分离时，离差可能已稳定，但部分样本的 logit 每轮仍在明显增长。
    if (maxStep > 0.1 || Math.abs(deviance - previous) >= 1e-8 * (0.1 + Math.abs(deviance))) {
      previous = deviance
      continue
    }
    const counts = [
      [0, 0],
      [0, 0],
    ]
    for (let i = 0; i < n; i++) {
      if (Math.abs(eta[i]) > Math.log(1e10 - 1)) throw new Error(unstable())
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
      const v = solveUpper(matrix, unit, p)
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
