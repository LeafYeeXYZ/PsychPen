import { ss, ssDiff } from '../base.ts'
import { p2t, t2p } from '../distribution/index.ts'
import type { Checkpoint } from '../qr.ts'
import { groupModel, modelTest } from './model.ts'

interface Prediction {
  estimate: number
  variance: number
  shared: number[]
}

function contrasts(predictions: Prediction[], mse: number, df: number, critical: number) {
  const pairs = []
  for (let i = 0; i < predictions.length; i++)
    for (let j = i + 1; j < predictions.length; j++) {
      const a = predictions[i],
        b = predictions[j]
      const difference = a.estimate - b.estimate
      const se = Math.sqrt(mse * (a.variance + b.variance + ssDiff(a.shared, b.shared)))
      const width = critical * se
      pairs.push({
        i,
        j,
        difference,
        se,
        low: difference - width,
        high: difference + width,
        p: t2p(difference / se, df),
      })
    }
  return pairs
}

/**
 * Fit ANCOVA with groups encoded as consecutive integers.
 *
 * 用连续整数编码的组别拟合协方差分析模型。
 *
 * @param codes - One group code per observation, from 0 to `k − 1`.
 *
 * 每条观测的组别编码，取值从 0 到 `k − 1`。
 *
 * @param k - Number of nonempty groups.
 *
 * 非空组的数量。
 *
 * @param controls - One column per covariate, aligned with `y`.
 *
 * 每个协变量一列，与 `y` 按行对齐。
 *
 * @param y - Outcome values in the same order as `codes`.
 *
 * 与 `codes` 顺序一致的因变量值。
 *
 * @param pause - Callback awaited between fitting steps.
 *
 * 拟合步骤之间调用并等待其完成的回调函数。
 *
 * @returns Group tests and pairwise contrasts. `means` gives raw group means and adjusted means at the overall covariate means.
 *
 * 组间检验及两两比较。`means` 给出各组的原始均值，以及将各协变量固定在全样本均值时的校正均值。
 */
export async function ancova(
  codes: number[],
  k: number,
  controls: number[][],
  y: number[],
  pause: Checkpoint,
) {
  const { sizes, data, df, responses, separate } = await groupModel(codes, k, controls, [y], pause)
  const c = controls.length
  const outcome = data[c]
  const mse = responses[0].error / df
  const critical = p2t(0.05, df)
  const predictions = sizes.map((n, i) => {
    // Solve Rᵀz = grand mean − group mean. The dot product of two such vectors,
    // scaled by MSE, gives the covariance induced by the shared slopes.
    const shared = []
    let estimate = outcome.deviations[i]
    for (let j = 0; j < c; j++) {
      const x = data[j]
      let value = -x.deviations[i]
      for (let h = 0; h < j; h++) value -= x.column[h] * shared[h]
      shared.push(value / x.column[j])
      estimate += shared[j] * outcome.column[j]
    }
    return { estimate, variance: 1 / n, shared }
  })
  const means = predictions.map(({ estimate, variance, shared }, i) => {
    const value = outcome.origin + (outcome.grand + estimate)
    const se = Math.sqrt(mse * (variance + ss(shared, 0)))
    return {
      n: sizes[i],
      raw: outcome.origin + (outcome.grand + outcome.deviations[i]),
      value,
      se,
      low: value - critical * se,
      high: value + critical * se,
    }
  })
  const pairs = contrasts(predictions, mse, df, critical)
  await pause()
  const result = { main: responses[0].test, means, pairs }
  if (!separate) return { ...result, slope: undefined, simple: [] }

  // Within-group QR coordinates isolate the extra variation explained by separate slopes.
  const beta = new Float64Array(c)
  for (let j = c - 1; j >= 0; j--) {
    let value = outcome.column[j]
    for (let h = j + 1; h < c; h++) value -= data[h].column[j] * beta[h]
    beta[j] = value / data[j].column[j]
  }
  let gain = 0
  for (const fit of separate.fits) {
    for (let j = 0; j < c; j++) {
      let value = fit[c][j]
      for (let h = j; h < c; h++) value -= fit[h][j] * beta[h]
      gain += value ** 2
    }
  }
  const slope = modelTest(gain, (k - 1) * c, separate.error, separate.df)
  const simple = []
  if (c === 1) {
    const x = controls[0]
    const lower = sizes.map(() => Infinity),
      upper = sizes.map(() => -Infinity)
    for (let i = 0; i < codes.length; i++) {
      const g = codes[i]
      const shifted = x[i] - data[0].origin
      lower[g] = Math.min(lower[g], shifted)
      upper[g] = Math.max(upper[g], shifted)
    }
    const low = Math.max(...lower),
      high = Math.min(...upper)
    if (low < high) {
      const cutoff = p2t(0.05, separate.df)
      for (const point of [low, low + (high - low) / 2, high]) {
        const at = separate.fits.map(([a, b], i) => {
          const z = (point - data[0].grand - data[0].deviations[i]) / a[0]
          return {
            estimate: outcome.deviations[i] + z * b[0],
            variance: 1 / sizes[i] + z ** 2,
            shared: [],
          }
        })
        const groupPairs = contrasts(at, separate.error / separate.df, separate.df, cutoff)
        for (const pair of groupPairs) simple.push({ point: data[0].origin + point, ...pair })
        await pause()
      }
    }
  }
  return { ...result, slope, simple }
}
