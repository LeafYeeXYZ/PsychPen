import { sum } from './base.ts'

export const RELATIVE_TOLERANCE = 64 * Number.EPSILON

// 在中心化后的残差与总变异间比较相对量级。平方和用容差的平方，保留微小但真实的变异。
export function isNegligibleSS(error: number, total: number) {
  return Number.isFinite(total) && error <= RELATIVE_TOLERANCE ** 2 * total
}

/** 各组都减去同一个原点后比较均值。组内另用各自的首个观测作原点，
 * 使两个仅相差常数的配对列保留完全相同的组内偏差。 */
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
