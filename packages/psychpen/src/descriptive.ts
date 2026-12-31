export * from './core/base.ts'

export * from './core/groups.ts'
export { kmeans1d } from './core/kmeans.ts'

import { sum, mean, median, quantile, sortedCopy, skewness, kurtosis } from './core/base.ts'
import { p2t } from './core/distribution/t.ts'
import { spread } from './core/moments.ts'
import { tx } from './locale.ts'
import { checkAlpha, vector } from './validation.ts'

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

/**
 * Percentile levels (0–100), scores for percentile ranks and significance level for the mean interval.
 * 百分位数的百分比（0–100）、计算百分等级的原始分数和均值区间的显著性水平。
 */
export type ExtendedDescriptiveOptions = {
  percentiles?: number[]
  scores?: number[]
  alpha?: number
}

/**
 * Summarize precision, spread and shape. The two-sided t interval defaults to 95%.
 * CV is the sample SD divided by a positive mean. MAD is the unscaled median absolute deviation.
 * Percentile ranks count values at or below each score as a percentage. Undefined estimates are NaN.
 *
 * 汇总均值精度、离散程度与分布形态。均值采用双侧 t 区间，默认置信水平为 95%。
 * CV 为样本标准差除以正均值，MAD 为未缩放的绝对离差中位数。
 * 百分等级为不高于指定分数的观测所占的百分比。无定义的估计返回 NaN。
 */
export function extendedDescriptives(
  values: number[],
  { percentiles = [], scores = [], alpha = 0.05 }: ExtendedDescriptiveOptions = {},
) {
  vector(values)
  checkAlpha(alpha)
  vector(scores, 0)
  vector(percentiles, 0)
  if (percentiles.some((p) => p < 0 || p > 100))
    throw new RangeError(tx('百分位须在 0 到 100 之间', 'Percentiles must be between 0 and 100.'))
  const sorted = sortedCopy(values)
  const n = values.length
  const avg = mean(values)
  const { sd } = spread(values)
  const se = sd / Math.sqrt(n)
  const width = n > 1 ? p2t(alpha, n - 1) * se : NaN
  const ci: [number, number] = [avg - width, avg + width]
  const center = median(sorted, true)
  return {
    se,
    ci,
    iqr: quantile(sorted, 0.75, true) - quantile(sorted, 0.25, true),
    cv: avg > 0 ? sd / avg : NaN,
    mad: median(values.map((x) => Math.abs(x - center))),
    skewness: skewness(values),
    excess: kurtosis(values),
    percentiles: percentiles.map((p) => quantile(sorted, p / 100, true)),
    percentileRanks: scores.map((score) => {
      let lo = 0,
        hi = n
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        if (sorted[mid] <= score) lo = mid + 1
        else hi = mid
      }
      return (100 * lo) / n
    }),
  }
}

export * from './core/plotDistributions.ts'
