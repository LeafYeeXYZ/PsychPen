import { quantile } from 'psychpen/descriptive'

import { tx } from '../locale'

/** 箱体使用与描述统计相同的线性插值分位数，须端取 1.5 IQR 范围内的实测值。 */
export function boxSummary(values: number[]) {
  if (!values.length || !values.every(Number.isFinite))
    throw new Error(
      tx('每个箱体至少需要一条有效的数值记录', 'Each box needs at least one valid numeric value.'),
    )
  const sample = values.toSorted((a, b) => a - b)
  const q1 = quantile(sample, 0.25, true)
  const median = quantile(sample, 0.5, true)
  const q3 = quantile(sample, 0.75, true)
  const margin = (q3 - q1) * 1.5
  let left = 0
  let right = sample.length - 1
  while (sample[left] < q1 - margin) left++
  while (sample[right] > q3 + margin) right--
  return {
    box: [sample[left], q1, median, q3, sample[right]],
    outliers: [...sample.slice(0, left), ...sample.slice(right + 1)],
  }
}
