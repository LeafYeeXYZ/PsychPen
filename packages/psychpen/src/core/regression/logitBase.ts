import { tx } from '../../locale.ts'
import { z2p } from '../distribution/index.ts'
import type { Checkpoint } from '../qr.ts'

export const unstable = () =>
  tx(
    '未收敛或存在极端预测概率，可能发生分离或参数不可识别，请检查稀疏类别和量纲',
    'Unstable fit or extreme probabilities. Check for separation, sparse categories and scaling',
  )
export const rankError = () =>
  tx(
    '无法拟合模型，请检查共线性、完全分离、稀疏类别或数值量纲',
    'Model fit failed. Check collinearity, separation, sparse categories and scaling',
  )

export function sigmoid(x: number, t = Math.exp(-Math.abs(x))) {
  return x >= 0 ? 1 / (1 + t) : t / (1 + t)
}

export function coefficientTest(level: number, b: number, se: number) {
  const z = b / se
  if (!(se > 0) || !Number.isFinite(se) || !Number.isFinite(z)) throw new Error(unstable())
  return [level, b, se, z, 2 * z2p(-Math.abs(z))]
}

export function likelihood(counts: number[], deviance: number, parameters: number) {
  const n = counts.reduce((a, b) => a + b, 0)
  const nullDeviance = -2 * counts.reduce((total, k) => total + k * Math.log(k / n), 0)
  const chi = nullDeviance - deviance
  if (!Number.isFinite(chi) || chi < -1e-9 * (1 + nullDeviance)) throw new Error(unstable())
  // The null model already estimates K − 1 intercepts or thresholds.
  return [
    Math.max(0, chi),
    parameters - counts.length + 1,
    deviance + 2 * parameters,
    deviance + Math.log(n) * parameters,
  ]
}

// Fit centered columns with unit RMS and retain the transformation for coefficient contrasts.
export async function design(predictors: number[][], pause: Checkpoint) {
  const columns: Float64Array[] = []
  const offsets: number[] = [],
    scales: number[] = []
  for (const values of predictors) {
    const n = values.length
    const origin = values[0]
    let total = 0
    const v = new Float64Array(n)
    for (let i = 0; i < n; i++) {
      v[i] = values[i] - origin
      total += v[i]
    }
    const delta = total / n
    let squares = 0
    for (let i = 0; i < n; i++) {
      v[i] -= delta
      squares += v[i] * v[i]
    }
    const scale = Math.sqrt(squares / n)
    if (!(scale > 0) || !Number.isFinite(scale)) throw new Error(rankError())
    for (let i = 0; i < n; i++) v[i] /= scale
    columns.push(v)
    scales.push(scale)
    offsets.push((origin + delta) / scale)
    await pause()
  }
  return { columns, offsets, scales }
}
