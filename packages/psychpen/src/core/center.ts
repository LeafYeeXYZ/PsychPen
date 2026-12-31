import { tx } from '../locale.ts'
import { ss, sum } from './base.ts'

export const RELATIVE_TOLERANCE = 64 * Number.EPSILON

// Squaring the relative tolerance preserves small but genuine residual variation.
export function isNegligibleSS(error: number, total: number) {
  return Number.isFinite(total) && error <= RELATIVE_TOLERANCE ** 2 * total
}

// ANOVA and regression report sums of squares in the original units. Reject zeros from underflow.
export function checkSumOfSquares(total: number, samples: number[][]) {
  if (Number.isFinite(total) && total > 0) return
  if (total === 0 && samples.every((col) => col.every((x) => x === samples[0][0]))) return
  throw new RangeError(
    tx(
      '平方和超出数值范围，请调整变量单位',
      'The sum of squares is outside the numeric range. Rescale the variables.',
    ),
  )
}

/**
 * Compare group means relative to a shared origin. Local offsets use each group’s first value.
 *
 * 用共同原点比较组均值。各组的局部偏移量以该组首个观测值为起点。
 */
export function centerGroups(values: number[][]) {
  const origin = values[0][0]
  const shifted: number[] = []
  const local: number[] = []
  const means: number[] = []
  const sums: number[] = []
  let n = 0
  for (const sample of values) {
    let difference = 0
    let deviation = 0
    for (const value of sample) {
      difference += value - origin
      deviation += value - sample[0]
    }
    shifted.push(difference / sample.length)
    local.push(deviation / sample.length)
    means.push(sample[0] + deviation / sample.length)
    sums.push(sample[0] * sample.length + deviation)
    n += sample.length
  }
  const grand = shifted[0] + sum(shifted.map((v, i) => values[i].length * (v - shifted[0]))) / n
  const between = sum(shifted.map((v, i) => values[i].length * (v - grand) ** 2))
  return { shifted, local, means, sums, between }
}

/**
 * Compute subject and error sums of squares for balanced data with one column per occasion.
 *
 * 计算平衡重复测量设计的被试间平方和与误差平方和，每列对应一次测量。
 */
export function pairedSums(values: number[][]) {
  const centered = centerGroups(values)
  const k = values.length
  const deviations = new Float64Array(k)
  let subjects = 0,
    error = 0
  for (let row = 0; row < values[0].length; row++) {
    let total = 0
    for (let i = 0; i < k; i++) {
      deviations[i] = values[i][row] - values[i][0] - centered.local[i]
      total += deviations[i] - deviations[0]
    }
    const subject = deviations[0] + total / k
    subjects += k * subject ** 2
    error += ss(deviations, subject)
  }
  return { ...centered, subjects, error }
}
