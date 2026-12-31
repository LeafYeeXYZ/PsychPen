import type { Checkpoint } from '../qr.ts'
import { rankError, unstable } from './logitBase.ts'

// Only the lower triangle holds observed information. An initial singularity suggests rank loss.
async function cholesky(matrix: Float64Array, d: number, initial: boolean, pause: Checkpoint) {
  for (let i = 0; i < d; i++) {
    const row = i * d
    for (let j = 0; j <= i; j++) {
      let value = matrix[row + j]
      for (let k = 0; k < j; k++) value -= matrix[row + k] * matrix[j * d + k]
      if (i === j) {
        if (!(value > 1e-14 * matrix[row + i])) throw new Error(initial ? rankError() : unstable())
        matrix[row + i] = Math.sqrt(value)
      } else matrix[row + j] = value / matrix[j * d + j]
    }
    if (i % 32 === 31) await pause()
  }
}

function forward(factor: Float64Array, values: Float64Array) {
  const d = values.length
  for (let i = 0; i < d; i++) {
    let value = values[i]
    for (let j = 0; j < i; j++) value -= factor[i * d + j] * values[j]
    values[i] = value / factor[i * d + i]
  }
}

// Var(cᵀb) = ‖L⁻¹c‖². Overwrite c to avoid forming the inverse.
export function contrast(factor: Float64Array, b: Float64Array, c: Float64Array) {
  let value = 0,
    variance = 0
  for (let i = 0; i < c.length; i++) value += c[i] * b[i]
  forward(factor, c)
  for (let i = 0; i < c.length; i++) variance += c[i] * c[i]
  const se = Math.sqrt(variance)
  if (se > 1e5) throw new Error(unstable())
  return [value, se] as const
}

export interface Evaluation {
  score: Float64Array
  info: Float64Array
  b: Float64Array
}

export async function newton(
  initial: Float64Array,
  evaluate: (fit: Evaluation) => Promise<number>,
  pause: Checkpoint,
  info: Float64Array = new Float64Array(initial.length ** 2),
) {
  const d = initial.length
  const score = new Float64Array(d)
  const at = (b: Float64Array) => {
    score.fill(0)
    info.fill(0)
    return evaluate({ b, score, info })
  }
  let b = initial,
    loss = await at(b)
  for (let iteration = 0; iteration < 60; iteration++) {
    await pause()
    await cholesky(info, d, iteration === 0, pause)
    const delta = score.slice()
    forward(info, delta)
    let max = 0,
      gain = 0
    for (let i = d - 1; i >= 0; i--) {
      let change = delta[i]
      for (let j = i + 1; j < d; j++) change -= info[j * d + i] * delta[j]
      delta[i] = change / info[i * d + i]
      max = Math.max(max, Math.abs(delta[i]))
      gain += delta[i] * score[i]
    }
    if (!Number.isFinite(loss + max + gain)) throw new Error(unstable())
    // A small coefficient update can still matter on the information scale.
    const converged = max < 1e-12
    if (converged && gain <= (32 * Number.EPSILON) ** 2 * (1 + loss))
      return { b, info, deviance: 2 * loss }
    // Backtracking also rejects crossed thresholds, which give infinite loss.
    const next = new Float64Array(d)
    let scale = 1
    for (;;) {
      for (let j = 0; j < d; j++) next[j] = b[j] + scale * delta[j]
      const trial = await at(next)
      if (Number.isFinite(trial) && trial <= loss - 1e-4 * scale * gain + 1e-14 * (1 + loss)) {
        b = next
        loss = trial
        break
      }
      scale /= 2
      if (scale < 1e-10) throw new Error(unstable())
      await pause()
    }
    if (converged) {
      // Evaluate standard errors at the same parameters as the final likelihood.
      await cholesky(info, d, false, pause)
      return { b, info, deviance: 2 * loss }
    }
  }
  throw new Error(unstable())
}
