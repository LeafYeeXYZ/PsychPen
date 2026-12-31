import { tx } from '../locale.ts'
import { checkAlpha, choice, vector } from '../validation.ts'
import { p2c } from './distribution/c.ts'
import { f2p, p2f } from './distribution/f.ts'
import { positiveQuantile, regularizedGamma } from './distribution/utils.ts'
import { p2z, z2p } from './distribution/z.ts'
import { spread } from './moments.ts'
import { alternatives, sampleStats, type Alternative } from './ttest/inference.ts'

/**
 * Settings for the χ² test of a normal population variance.
 *
 * 正态总体方差的 χ² 检验选项。
 */
export interface VarianceTestOptions {
  /**
   * Significance level, default 0.05.
   *
   * 显著性水平，默认为 0.05。
   */
  alpha?: number
  /**
   * Direction relative to the null value, two-sided by default.
   *
   * 相对于原假设值的检验方向，默认为双侧。
   */
  alternative?: Alternative
}

/**
 * Options for comparing the variances of two independent normal populations with an F test.
 *
 * 两个独立正态总体方差比的 F 检验选项。
 */
export interface VarianceRatioTestOptions extends VarianceTestOptions {
  /**
   * Positive variance ratio under the null hypothesis, default 1.
   *
   * 原假设下的方差比，须为正数，默认为 1。
   */
  ratio?: number
}

/**
 * Settings for testing a mean or mean difference with known population standard deviations.
 *
 * 已知总体标准差时检验均值或均值差的选项。
 */
export interface ZTestOptions {
  /**
   * Null mean or mean difference, default 0.
   *
   * 原假设下的均值或均值差，默认为 0。
   */
  mu?: number
  /**
   * Significance level, default 0.05.
   *
   * 显著性水平，默认为 0.05。
   */
  alpha?: number
  /**
   * Direction relative to the null value, two-sided by default.
   *
   * 相对于原假设值的检验方向，默认为双侧。
   */
  alternative?: Alternative
}

function intervalTail(alpha: number, alternative: Alternative) {
  checkAlpha(alpha)
  choice(alternative, alternatives)
  return alternative === 'two.sided' ? alpha / 2 : alpha
}

function standardError(x: number[], sigma: number) {
  vector(x)
  if (!(sigma > 0 && Number.isFinite(sigma)))
    throw new RangeError(tx('总体标准差须为有限正数', 'Supply a finite positive population SD.'))
  return sigma / Math.sqrt(x.length)
}

function inferZ(
  estimate: number,
  remainder: number,
  se: number,
  { mu = 0, alpha = 0.05, alternative = 'two.sided' }: ZTestOptions,
) {
  const tail = intervalTail(alpha, alternative)
  if (!Number.isFinite(mu))
    throw new RangeError(tx('检验值须为有限数值', 'Supply a finite null value.'))
  if (!(se > 0 && Number.isFinite(se) && Number.isFinite(estimate)))
    throw new RangeError(tx('请调整数据与标准差的单位', 'Rescale the data and population SDs.'))
  const delta = estimate - mu
  const z = Number.isFinite(delta) ? (delta + remainder) / se : estimate / se - mu / se
  const p =
    alternative === 'two.sided' ? 2 * z2p(-Math.abs(z)) : z2p(alternative === 'less' ? z : -z)
  const width = -p2z(tail) * se
  const ci: [number, number] = [
    alternative === 'less' ? -Infinity : estimate + (remainder - width),
    alternative === 'greater' ? Infinity : estimate + (remainder + width),
  ]
  return { estimate, se, z, p, ci }
}

/**
 * Test a population mean with known population SD `sigma`. The interval estimates the mean.
 *
 * 在已知总体标准差 `sigma` 时检验总体均值，置信区间针对总体均值。
 */
export function oneSampleZTest(x: number[], sigma: number, options: ZTestOptions = {}) {
  const se = standardError(x, sigma)
  const { mean, remainder } = sampleStats(x)
  return inferZ(mean, remainder, se, options)
}

/**
 * Test the mean of `x` minus the mean of `y` for independent samples with known
 * population SDs `sigma1` and `sigma2`. The interval estimates the mean difference.
 *
 * 已知两个独立总体的标准差 `sigma1` 和 `sigma2` 时检验均值差。
 * 均值差及其置信区间均以 `x` 组减 `y` 组计算。
 */
export function independentZTest(
  x: number[],
  y: number[],
  sigma1: number,
  sigma2: number,
  options: ZTestOptions = {},
) {
  const se = Math.hypot(standardError(x, sigma1), standardError(y, sigma2))
  const a = sampleStats(x),
    b = sampleStats(y)
  const difference = a.mean - b.mean
  const remainder = a.remainder - b.remainder
  const estimate = difference + remainder
  return inferZ(estimate, difference - estimate + remainder, se, options)
}

function sampleVariance(x: number[]) {
  vector(x, 2)
  const { variance } = spread(x)
  if (!(variance > 0 && Number.isFinite(variance)))
    throw new RangeError(
      tx('每组样本方差须为有限正数', 'Each sample must have finite positive variance.'),
    )
  return variance
}

// Inverting the lower tail directly preserves small probabilities lost in 1 − tail.
function lowerCritical(tail: number, df: number) {
  if (tail >= 0.001) return p2c(1 - tail, df)
  return positiveQuantile(df, (q) => regularizedGamma(df / 2, q / 2, 'lower') < tail)
}

/**
 * Test the variance of a normal population against `nullVariance` using χ².
 * Supply at least two observations with positive sample variance. `ci` estimates the population variance.
 *
 * 用 χ² 检验正态总体方差是否等于 `nullVariance`。至少需两个观测值，样本方差须为正。`ci` 是总体方差的置信区间。
 */
export function varianceTest(
  x: number[],
  nullVariance: number,
  { alpha = 0.05, alternative = 'two.sided' }: VarianceTestOptions = {},
) {
  const tail = intervalTail(alpha, alternative)
  if (!(nullVariance > 0 && Number.isFinite(nullVariance)))
    throw new RangeError(tx('假设方差须为有限正数', 'Supply a finite positive null variance.'))
  const variance = sampleVariance(x)
  const df = x.length - 1
  const chiSquare = (variance / nullVariance) * df
  const lower = alternative === 'less' || (alternative === 'two.sided' && chiSquare < df)
  const area = regularizedGamma(df / 2, chiSquare / 2, lower ? 'lower' : 'upper')
  const p = alternative === 'two.sided' ? 2 * Math.min(area, 1 - area) : area
  const ci: [number, number] = [
    alternative === 'less' ? 0 : variance * (df / p2c(tail, df)),
    alternative === 'greater' ? Infinity : variance * (df / lowerCritical(tail, df)),
  ]
  return { variance, chiSquare, df, p, ci }
}

/**
 * Test the variance ratio of two independent normal populations. Each sample
 * needs at least two values with positive variance. The numerator is the variance of `x`.
 *
 * 用 F 检验比较两个独立正态总体的方差比。每组至少需两个观测值，样本方差须为正。
 * 方差比以 `x` 组方差为分子。
 */
export function varianceRatioTest(
  x: number[],
  y: number[],
  { ratio: nullRatio = 1, alpha = 0.05, alternative = 'two.sided' }: VarianceRatioTestOptions = {},
) {
  const tail = intervalTail(alpha, alternative)
  if (!(nullRatio > 0 && Number.isFinite(nullRatio)))
    throw new RangeError(
      tx('假设方差比须为有限正数', 'Supply a finite positive null variance ratio.'),
    )
  const variance1 = sampleVariance(x),
    variance2 = sampleVariance(y)
  const df1 = x.length - 1,
    df2 = y.length - 1
  const ratio = variance1 / variance2
  if (!(ratio > 0 && Number.isFinite(ratio)))
    throw new RangeError(
      tx('方差比超出可表示范围', 'The variance ratio is outside the numeric range.'),
    )
  const f = ratio / nullRatio
  const p =
    alternative === 'less' ? f2p(1 / f, df2, df1) : f2p(f, df1, df2, alternative === 'two.sided')
  const ci: [number, number] = [
    alternative === 'less' ? 0 : ratio / p2f(tail, df1, df2),
    alternative === 'greater' ? Infinity : ratio * p2f(tail, df2, df1),
  ]
  return { variance1, variance2, ratio, f, df1, df2, p, ci }
}
