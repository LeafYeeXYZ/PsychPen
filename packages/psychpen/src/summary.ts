import { sum } from './core/base.ts'
import { inference as pearsonInference } from './core/correlation/pearson.ts'
import { f2p, p2c, p2t, p2z } from './core/distribution/index.ts'
import { inferZ, lowerCritical, type ZTestOptions } from './core/parametric.ts'
import { inferT } from './core/ttest/inference.ts'
import { tx } from './locale.ts'
import type { TTestOptions } from './tests.ts'
import { checkAlpha, countTotal, invalidValue } from './validation.ts'

/**
 * Sample summaries for one group, with the sample variance computed using n − 1.
 *
 * 一组样本的汇总统计量，样本方差以 n − 1 为分母。
 */
export interface SummarySample {
  /**
   * Number of observations, at least two.
   *
   * 观测数，至少为 2。
   */
  n: number
  /**
   * Sample mean.
   *
   * 样本均值。
   */
  mean: number
  /**
   * Sample SD. Zero is allowed in some but not all groups of independent t tests, independent
   * mean difference intervals and ordinary ANOVA.
   *
   * 样本标准差。独立样本 t 检验、独立组均值差区间和普通方差分析允许部分组的标准差为零。
   */
  sd: number
}

/**
 * Sample summaries and a known population SD for Z inference.
 *
 * Z 检验所用的样本汇总统计量和已知总体标准差。
 */
export interface SummaryZSample {
  /**
   * Number of observations, at least one.
   *
   * 观测数，至少为 1。
   */
  n: number
  /**
   * Sample mean.
   *
   * 样本均值。
   */
  mean: number
  /**
   * Known positive population SD.
   *
   * 已知的总体标准差，须为正。
   */
  sigma: number
}

/**
 * Paired differences or the marginal SDs and correlation from the same complete pairs.
 *
 * 配对差值或同一批完整配对的两次测量标准差和相关系数。
 *
 * @inline
 */
type PairedSummary = {
  /**
   * Number of complete pairs, at least two.
   *
   * 完整配对数，至少为 2。
   */
  n: number
  /**
   * Sample mean of the paired differences A − B.
   *
   * 配对差值 A − B 的样本均值。
   */
  meanDiff: number
} & (
  | {
      /**
       * Positive sample SD of A − B.
       *
       * 差值 A − B 的样本标准差，须为正。
       */
      sdDiff: number
    }
  | {
      /**
       * Positive sample SD of A.
       *
       * A 的样本标准差，须为正。
       */
      sdA: number
      /**
       * Positive sample SD of B.
       *
       * B 的样本标准差，须为正。
       */
      sdB: number
      /**
       * Pearson correlation of A and B, from −1 to 1. With two pairs, only ±1 is possible.
       *
       * A 和 B 的 Pearson 相关系数，取值为 −1 到 1。只有两对观测时仅可取 ±1。
       */
      r: number
    }
)

/**
 * Independent sample summaries in subtraction order.
 *
 * 按相减顺序给出两独立样本的汇总统计量。
 *
 * @inline
 */
type IndependentSummary = {
  /**
   * First sample.
   *
   * 第一组样本。
   */
  a: SummarySample
  /**
   * Sample whose mean is subtracted.
   *
   * 均值作为减数的样本。
   */
  b: SummarySample
}

/**
 * Sufficient statistics for one test or interval. Select the method by its identifier.
 *
 * 一项检验或区间估计所需的汇总统计量，按标识符选择方法。
 */
export type SummaryInput = {
  /**
   * Significance level in (0, 1), default 0.05.
   *
   * 显著性水平，取值在 (0, 1) 内，默认为 0.05。
   */
  alpha?: number
} & (
  | ({
      /**
       * One-sample t test.
       *
       * 单样本 t 检验。
       */
      method: 'oneT'
    } & SummarySample &
      TTestOptions)
  | ({
      /**
       * Pooled or Welch independent t test.
       *
       * 合并方差或 Welch 独立样本 t 检验。
       */
      method: 'independentT' | 'welchT'
    } & IndependentSummary &
      TTestOptions)
  | ({
      /**
       * Paired t test.
       *
       * 配对样本 t 检验。
       */
      method: 'pairedT'
    } & PairedSummary &
      TTestOptions)
  | ({
      /**
       * One-sample Z test.
       *
       * 单样本 Z 检验。
       */
      method: 'oneZ'
    } & SummaryZSample &
      ZTestOptions)
  | ({
      /**
       * Independent Z test for A − B.
       *
       * 独立样本 Z 检验，均值差按 A − B 计算。
       */
      method: 'independentZ'
      /**
       * First sample and its population SD.
       *
       * 第一组样本及对应的总体标准差。
       */
      a: SummaryZSample
      /**
       * Second sample and its population SD.
       *
       * 第二组样本及对应的总体标准差。
       */
      b: SummaryZSample
    } & ZTestOptions)
  | {
      /**
       * Ordinary or Welch one-way ANOVA.
       *
       * 普通或 Welch 单因素方差分析。
       */
      method: 'anova' | 'welchAnova'
      /**
       * Two or more independent groups.
       *
       * 至少两个独立组。
       */
      groups: SummarySample[]
    }
  | {
      /**
       * Two-sided test of zero Pearson correlation.
       *
       * Pearson 零相关双侧检验。
       */
      method: 'pearson'
      /**
       * Number of complete pairs, at least three.
       *
       * 完整配对数，至少为 3。
       */
      n: number
      /**
       * Pearson sample correlation in [−1, 1].
       *
       * 样本 Pearson 相关系数，取值在 [−1, 1] 内。
       */
      r: number
    }
  | ({
      /**
       * One-sample t interval.
       *
       * 单样本均值的 t 区间。
       */
      method: 'mean'
    } & SummarySample)
  | ({
      /**
       * Independent mean difference interval.
       *
       * 两独立组的均值差区间。
       */
      method: 'difference'
      /**
       * Pool the two variances if true. Defaults to Welch's interval.
       *
       * 设为 true 时合并两组方差，默认使用 Welch 区间。
       */
      pooled?: boolean
    } & IndependentSummary)
  | {
      /**
       * Normal population variance or SD interval.
       *
       * 正态总体方差或标准差区间。
       */
      method: 'variance' | 'sd'
      /**
       * Number of observations, at least two.
       *
       * 观测数，至少为 2。
       */
      n: number
      /**
       * Positive sample SD using n − 1 degrees of freedom.
       *
       * 以 n − 1 为自由度的样本标准差，须为正。
       */
      sd: number
    }
  | {
      /**
       * Wilson score interval without continuity correction.
       *
       * 不作连续性校正的 Wilson 得分区间。
       */
      method: 'proportion'
      /**
       * Positive number of independent trials.
       *
       * 独立试验次数，须为正整数。
       */
      n: number
      /**
       * Number of successes, from 0 to n.
       *
       * 成功次数，取 0 至 n 的整数。
       */
      successes: number
    }
)

/**
 * A test or interval calculated from summaries. Only statistics applicable to the method are included.
 *
 * 根据汇总数据得到的检验或区间估计结果，仅包含该方法适用的统计量。
 */
export interface SummaryResult {
  /**
   * Selected test or interval.
   *
   * 所选检验或区间估计方法。
   */
  method: SummaryInput['method']
  /**
   * Total sample size or number of complete pairs.
   *
   * 总样本量或完整配对数。
   */
  n: number
  /**
   * Significance level.
   *
   * 显著性水平。
   */
  alpha: number
  /**
   * Sample mean, difference A − B, correlation, variance, SD or proportion.
   *
   * 样本均值、差值 A − B、相关系数、方差、标准差或比例。
   */
  estimate?: number
  /**
   * Interval for the parameter at level 1 − alpha. Omitted for ANOVA and for Pearson tests
   * with three pairs or perfect correlation.
   *
   * 参数的置信区间，置信水平为 1 − alpha。方差分析、仅有三对观测或完全相关的 Pearson 检验不返回区间。
   */
  ci?: [number, number]
  /**
   * Standard error of the mean or difference.
   *
   * 均值或均值差的标准误。
   */
  se?: number
  /**
   * Degrees of freedom for t or χ².
   *
   * t 或 χ² 分布的自由度。
   */
  df?: number
  /**
   * Signed t statistic, infinite for perfect correlation.
   *
   * 带符号的 t 统计量，完全相关时取无穷大或负无穷大。
   */
  t?: number
  /**
   * Signed Z statistic.
   *
   * 带符号的 Z 统计量。
   */
  z?: number
  /**
   * Test p-value.
   *
   * 检验的 p 值。
   */
  p?: number
  /**
   * ANOVA F statistic.
   *
   * 方差分析的 F 统计量。
   */
  f?: number
  /**
   * Numerator degrees of freedom.
   *
   * 分子自由度。
   */
  df1?: number
  /**
   * Denominator degrees of freedom.
   *
   * 分母自由度。
   */
  df2?: number
  /**
   * Estimate minus the null value divided by the sample SD, the SD of paired differences
   * or the pooled SD for both independent t tests.
   *
   * 估计值减去原假设值后，除以样本标准差、配对差值标准差或两组的合并标准差。两种独立样本 t 检验均用合并标准差。
   */
  cohenD?: number
  /**
   * Between-group sum of squares divided by total sum of squares for ordinary ANOVA.
   *
   * 普通方差分析中组间平方和占总平方和的比例。
   */
  eta2?: number
  /**
   * Sample SD of paired differences, supplied or derived.
   *
   * 输入或推算得到的配对差值样本标准差。
   */
  sdDiff?: number
}

function sampleSize(n: number, min = 2) {
  if (!Number.isSafeInteger(n) || n < min)
    throw new RangeError(
      tx('样本量须为不小于 {0} 的整数', 'Sample size must be an integer of at least {0}.', min),
    )
}

function sampleSD(sd: number, zero = false) {
  if (!Number.isFinite(sd) || sd < 0 || (!zero && sd === 0))
    throw new RangeError(
      zero
        ? tx('样本标准差须为非负有限数', 'Sample SD must be finite and nonnegative.')
        : tx('样本标准差须为有限正数', 'Sample SD must be finite and positive.'),
    )
}

function checkSample(sample: SummarySample, zero = false) {
  sampleSize(sample?.n)
  if (!Number.isFinite(sample.mean)) invalidValue()
  sampleSD(sample.sd, zero)
}

function knownError(sample: SummaryZSample) {
  sampleSize(sample?.n, 1)
  if (!Number.isFinite(sample.mean)) invalidValue()
  if (!Number.isFinite(sample.sigma) || !(sample.sigma > 0))
    throw new RangeError(tx('总体标准差须为有限正数', 'Supply a finite positive population SD.'))
  return sample.sigma / Math.sqrt(sample.n)
}

function checkCorrelation(r: number) {
  if (!Number.isFinite(r) || Math.abs(r) > 1)
    throw new RangeError(tx('相关系数须在 −1 和 1 之间', 'Correlation must be between −1 and 1.'))
}

function differenceSD(input: PairedSummary) {
  const { n, meanDiff } = input
  sampleSize(n)
  if (!Number.isFinite(meanDiff)) invalidValue()
  if ('sdDiff' in input) {
    if ('r' in input || 'sdA' in input || 'sdB' in input)
      throw new RangeError(
        tx(
          '已提供差值标准差，请勿同时提供两次测量的标准差或相关系数',
          'Supply either the SD of differences or both measurement SDs and their correlation.',
        ),
      )
    sampleSD(input.sdDiff)
    return input.sdDiff
  }
  const { sdA, sdB, r } = input
  if (sdA == null || sdB == null || r == null)
    throw new RangeError(
      tx(
        '配对检验需要差值标准差，或两次测量的标准差及相关系数',
        'A paired test requires the SD of differences or both measurement SDs and their correlation.',
      ),
    )
  sampleSD(sdA)
  sampleSD(sdB)
  checkCorrelation(r)
  if (n === 2 && Math.abs(r) !== 1)
    throw new RangeError(
      tx('只有两对观测时，相关系数只能是 ±1', 'With two pairs, r must equal ±1.'),
    )
  // This form retains the small difference when the two SDs are close and r approaches 1.
  const sd = Math.hypot(sdA - sdB, Math.sqrt(sdA) * Math.sqrt(sdB) * Math.sqrt(2 * (1 - r)))
  if (!(sd > 0 && Number.isFinite(sd)))
    throw new RangeError(
      tx(
        '配对差值的标准差须为有限正数',
        'The SD of paired differences must be finite and positive.',
      ),
    )
  return sd
}

function rescale(): never {
  throw new RangeError(
    tx(
      '结果超出数值范围，请调整计量单位或置信水平',
      'Result outside numeric range. Change units or the confidence level.',
    ),
  )
}

function meanInference(
  input: SummaryInput & TTestOptions,
  n: number,
  estimate: number,
  sd: number,
  se = sd / Math.sqrt(n),
  df = n - 1,
): SummaryResult {
  const { method, alpha = 0.05, alternative = 'two.sided', mu = 0 } = input
  if (!(
    se > 0 &&
    Number.isFinite(se) &&
    Number.isFinite(estimate) &&
    df > 0 &&
    Number.isFinite(df)
  ))
    rescale()
  const base = { method, n, alpha, estimate, se, df }
  if (method === 'mean' || method === 'difference') {
    const width = p2t(alpha, df) * se
    return { ...base, ci: [estimate - width, estimate + width] }
  }
  const { t, p, ci, delta } = inferT(estimate, mu, se, df, alpha, alternative)
  return { ...base, t, p, ci, cohenD: delta / sd }
}

function independentMeans(
  input: Extract<SummaryInput, { method: 'independentT' | 'welchT' | 'difference' }>,
) {
  const { a, b, method } = input
  checkSample(a, true)
  checkSample(b, true)
  if (method === 'difference' && input.pooled !== undefined && typeof input.pooled !== 'boolean')
    throw new RangeError(tx('请指定是否合并方差', 'Specify whether to pool variances.'))
  const n = countTotal([a.n, b.n])
  const estimate = a.mean - b.mean
  const pooled = Math.hypot(
    a.sd * Math.sqrt((a.n - 1) / (n - 2)),
    b.sd * Math.sqrt((b.n - 1) / (n - 2)),
  )
  sampleSD(pooled)
  if (method === 'independentT' || (method === 'difference' && input.pooled))
    return meanInference(input, n, estimate, pooled, pooled * Math.sqrt(1 / a.n + 1 / b.n), n - 2)
  const x = a.sd / Math.sqrt(a.n),
    y = b.sd / Math.sqrt(b.n)
  const se = Math.hypot(x, y)
  const df = 1 / ((x / se) ** 4 / (a.n - 1) + (y / se) ** 4 / (b.n - 1))
  return meanInference(input, n, estimate, pooled, se, df)
}

function anovaSummary(
  method: 'anova' | 'welchAnova',
  groups: SummarySample[],
  alpha: number,
): SummaryResult {
  if (!Array.isArray(groups) || groups.length < 2)
    throw new RangeError(tx('至少需要两个有效组别', 'At least two valid groups are required.'))
  for (const group of groups) checkSample(group, method === 'anova')
  const counts = groups.map((g) => g.n)
  const n = countTotal(counts)
  const k = groups.length
  const df1 = k - 1
  const base = { method, n, alpha, df1 }
  if (method === 'anova') {
    // Work in units of the largest SD to avoid squaring very large or very small measurements.
    const scale = groups.reduce((max, g) => Math.max(max, g.sd), 0)
    sampleSD(scale)
    const shifted = groups.map((g) => (g.mean - groups[0].mean) / scale)
    const center = sum(shifted.map((x, i) => x * counts[i])) / n
    const between = sum(shifted.map((x, i) => counts[i] * (x - center) ** 2))
    const within = sum(groups.map((g) => (g.n - 1) * (g.sd / scale) ** 2))
    const df2 = n - k
    const f = between / df1 / (within / df2)
    if (!Number.isFinite(f)) rescale()
    return { ...base, f, df2, p: f2p(f, df1, df2), eta2: between / (between + within) }
  }
  // Center on the most precise group so its residual stays accurate for unequal variances.
  const se = groups.map((g) => g.sd / Math.sqrt(g.n))
  const anchor = se.reduce((i, v, j) => (v < se[i] ? j : i), 0)
  const weights = se.map((v) => (se[anchor] / v) ** 2)
  const total = sum(weights)
  const shifted = groups.map((g) => g.mean - groups[anchor].mean)
  const center = sum(shifted.map((m, i) => m * (weights[i] / total)))
  const correction =
    sum(weights.map((w, i) => (1 - w / total) ** 2 / (counts[i] - 1))) / (k * k - 1)
  const df2 = 1 / (3 * correction)
  const f =
    sum(shifted.map((m, i) => ((m - center) / se[i]) ** 2)) / (df1 * (1 + 2 * (k - 2) * correction))
  if (!Number.isFinite(f)) rescale()
  return { ...base, f, df2, p: f2p(f, df1, df2) }
}

function calculate(input: SummaryInput): SummaryResult {
  const { method, alpha = 0.05 } = input
  if (!Number.isFinite(alpha)) invalidValue()
  checkAlpha(alpha)
  if (alpha / 2 === 0) rescale()
  switch (method) {
    case 'oneT':
    case 'mean':
      checkSample(input)
      return meanInference(input, input.n, input.mean, input.sd)
    case 'pairedT': {
      const sdDiff = differenceSD(input)
      return { ...meanInference(input, input.n, input.meanDiff, sdDiff), sdDiff }
    }
    case 'independentT':
    case 'welchT':
    case 'difference':
      return independentMeans(input)
    case 'oneZ': {
      const se = knownError(input)
      return { method, n: input.n, alpha, ...inferZ(input.mean, 0, se, input) }
    }
    case 'independentZ': {
      const { a, b } = input
      const se = Math.hypot(knownError(a), knownError(b))
      const n = countTotal([a.n, b.n])
      return { method, n, alpha, ...inferZ(a.mean - b.mean, 0, se, input) }
    }
    case 'anova':
    case 'welchAnova':
      return anovaSummary(method, input.groups, alpha)
    case 'pearson': {
      const { n, r } = input
      sampleSize(n, 3)
      checkCorrelation(r)
      const { t, p, df, ci } = pearsonInference(r, n, alpha)
      return { method, n, alpha, estimate: r, t, p, df, ci: Math.abs(r) === 1 ? undefined : ci }
    }
    case 'variance':
    case 'sd': {
      const { n, sd } = input
      sampleSize(n)
      sampleSD(sd)
      const df = n - 1
      const estimate = method === 'sd' ? sd : sd ** 2
      const endpoint = (q: number) =>
        method === 'sd' ? sd * Math.sqrt(df / q) : estimate * (df / q)
      const ci: [number, number] = [
        endpoint(p2c(alpha / 2, df)),
        endpoint(lowerCritical(alpha / 2, df)),
      ]
      if (!(ci[0] > 0)) rescale()
      return { method, n, alpha, estimate, df, ci }
    }
    case 'proportion': {
      const { n, successes } = input
      sampleSize(n, 1)
      if (!Number.isSafeInteger(successes) || successes < 0 || successes > n)
        throw new RangeError(
          tx(
            '事件次数须为 0 至样本量之间的整数',
            'The event count must be an integer from zero to the sample size.',
          ),
        )
      const estimate = successes / n
      const z = -p2z(alpha / 2)
      const center = successes + (z * z) / 2
      const width = z * Math.sqrt(estimate * (n - successes) + (z * z) / 4)
      const denominator = n + z * z
      const ci: [number, number] = [
        successes === 0 ? 0 : (center - width) / denominator,
        successes === n ? 1 : (center + width) / denominator,
      ]
      return { method, n, alpha, estimate, ci }
    }
    default:
      throw new RangeError(tx('请选择汇总分析方法', 'Choose a summary analysis method.'))
  }
}

/**
 * Run a test or compute a confidence interval directly from summary statistics.
 * Use sample SDs for t tests and ANOVA, and known population SDs for Z tests.
 * Pearson intervals use Fisher's transformation for four or more pairs with |r| < 1.
 *
 * 根据汇总统计量直接检验或估计置信区间。t 检验和方差分析用样本标准差，Z 检验用已知的总体标准差。
 * 至少四对观测且 |r| < 1 时，Pearson 相关区间采用 Fisher 变换。
 *
 * @param input - Method and summaries. For paired data, provide either the SD of differences or both SDs and the correlation.
 *
 * 方法及汇总数据。配对数据可提供差值标准差，或同时提供两次测量的标准差和相关系数。
 *
 * @returns Unrounded statistics. One-sided t and Z intervals have one infinite endpoint.
 *
 * 未舍入的统计量。单侧 t 和 Z 区间有一个无穷端点。
 *
 * @throws If the summaries are insufficient, inconsistent or outside the numeric range.
 *
 * 汇总统计量不足、相互矛盾或超出数值范围时抛出异常。
 */
export function summaryAnalysis(input: SummaryInput): SummaryResult {
  const result = calculate(input)
  const { ci, p } = result
  const alternative = 'alternative' in input ? input.alternative : 'two.sided'
  if (p !== undefined && !(p >= 0 && p <= 1)) rescale()
  if (result.z !== undefined && !Number.isFinite(result.z)) rescale()
  if (
    ci &&
    ((!Number.isFinite(ci[0]) && alternative !== 'less') ||
      (!Number.isFinite(ci[1]) && alternative !== 'greater'))
  )
    rescale()
  return result
}
