export * from './core/base.ts'

export * from './core/groups.ts'
export { kmeans1d } from './core/kmeans.ts'

import { sum, mean, median, quantile, sortedCopy } from './core/base.ts'
import { spread } from './core/moments.ts'
import { vector } from './validation.ts'

/**
 * Summarize one column of finite values. Quartiles use linear interpolation.
 * Sample variance uses n − 1 as the divisor. With one observation, both `variance` and `sd` are `NaN`.
 *
 * 汇总一列有限数值，按线性插值计算四分位数。样本方差以 n − 1 为分母。
 * 只有一个观测值时，方差 `variance` 和标准差 `sd` 均为 `NaN`。
 */
export function describe(values: number[]) {
  vector(values)
  const sorted = sortedCopy(values)
  const avg = mean(values)
  const { sd, variance } = spread(values)
  let unique = 0,
    highest = 0,
    mode
  for (let i = 0; i < sorted.length;) {
    let end = i + 1
    while (end < sorted.length && sorted[end] === sorted[i]) end++
    if (end - i > highest) {
      highest = end - i
      mode = sorted[i]
    }
    unique++
    i = end
  }
  return {
    n: values.length,
    unique,
    sum: sum(values),
    mean: avg,
    median: median(sorted, true),
    q1: quantile(sorted, 0.25, true),
    q3: quantile(sorted, 0.75, true),
    mode: values.length > 1 && highest === 1 ? undefined : mode,
    sd,
    variance,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    range: sorted[sorted.length - 1] - sorted[0],
  }
}

export * from './core/plotDistributions.ts'
