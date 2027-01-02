/**
 * Summarize distributions, transform scores and compute statistics for plots.
 *
 * 汇总分布特征，转换分数并计算绘图统计量。
 *
 * @module descriptive
 */

export {
  sortedCopy,
  sum,
  mean,
  median,
  quantile,
  min,
  max,
  range,
  cov,
  kurtosis,
  skewness,
  vari,
  std,
  corr,
  mode,
  centralize,
  standardize,
} from './core/base.ts'

export { bootstrap, type BootstrapOptions, type BootstrapResult } from './core/bootstrap.ts'
export { uniqueVariables, encodeGroups, sortGroupLabels, type Observation } from './core/groups.ts'
export {
  aggregateTrials,
  type TrialOutcome,
  type TrialExclusion,
  type TrialData,
  type TrialMetric,
  type TrialContrast,
  type TrialOptions,
  type TrialCell,
  type TrialResult,
} from './experiment.ts'
export { kmeans1d } from './core/kmeans.ts'

import { sum, mean, median, quantile, sortedCopy, skewness, kurtosis } from './core/base.ts'
import { p2t } from './core/distribution/t.ts'
import { spread } from './core/moments.ts'
import { tx } from './locale.ts'
import { checkAlpha, vector } from './validation.ts'

/**
 * Return the sample size, mean, sample SD, linearly interpolated quartiles and other descriptive statistics.
 * Sample variance uses n − 1 as the divisor. With one observation, both `variance` and `sd` are `NaN`.
 *
 * 返回样本量、均值、样本标准差和线性插值得到的四分位数等。样本方差以 n − 1 为分母。
 * 只有一个观测值时，方差 `variance` 和标准差 `sd` 均为 `NaN`。
 *
 * @param values - A nonempty column of finite observations.
 *
 * 一列有限数值，至少有一个观测值。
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
 * Options for percentiles, percentile ranks and the confidence interval for the mean.
 *
 * 百分位数、百分等级和均值置信区间的计算选项。
 */
export type ExtendedDescriptiveOptions = {
  /**
   * Percentile levels from 0 to 100, in the desired output order.
   *
   * 按输出顺序列出所需的百分位，范围为 0 至 100。
   */
  percentiles?: number[]
  /**
   * Raw scores for which to report the percentage of observations at or below each score.
   *
   * 要计算百分等级的原始分数。百分等级为不高于该分数的观测所占的百分比。
   */
  scores?: number[]
  /**
   * Significance level for the two-sided confidence interval for the mean. Defaults to 0.05.
   *
   * 均值双侧置信区间的显著性水平，默认为 0.05。
   */
  alpha?: number
}

/**
 * Return the mean SE and two-sided t interval (95% by default), IQR, CV, MAD, skewness and excess kurtosis.
 * CV is the sample SD divided by a positive mean. MAD is the unscaled median absolute deviation.
 * Percentile ranks count values at or below each score as a percentage. Undefined estimates are NaN.
 *
 * 返回均值标准误与双侧 t 区间（默认 95%）、四分位距、CV、MAD、偏度和超额峰度。
 * CV 为样本标准差除以正均值，MAD 为未缩放的绝对离差中位数。
 * 百分等级为不高于指定分数的观测所占的百分比。无定义的估计返回 NaN。
 *
 * @param values - A nonempty column of finite observations.
 *
 * 一列有限数值，至少有一个观测值。
 *
 * @param options - Set `percentiles` for quantiles, `scores` for percentile ranks and `alpha` for the mean interval.
 *
 * 用 `percentiles` 指定要计算的百分位，用 `scores` 指定要查百分等级的分数，用 `alpha` 设置均值区间的显著性水平。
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

export {
  meanSummary,
  meanError,
  boxSummary,
  quantilePairs,
  histogram,
  densityCurve,
  likertSummary,
  type ErrorSize,
} from './core/plotDistributions.ts'

export {
  samplingSimulation,
  type SamplingOptions,
  type SamplingPopulation,
  type SamplingBins,
  type SamplingInterval,
  type SamplingResult,
} from './core/simulation.ts'
