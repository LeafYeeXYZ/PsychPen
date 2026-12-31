/**
 * Test means, variances and distributional assumptions for numeric samples.
 *
 * 检验数值样本的均值、方差和分布假设。
 *
 * @module tests
 */

export {
  oneSampleZTest,
  independentZTest,
  varianceTest,
  varianceRatioTest,
  type VarianceTestOptions,
  type VarianceRatioTestOptions,
  type ZTestOptions,
} from './core/parametric.ts'
export {
  alternatives,
  type Alternative,
  OneSampleTTest,
  PeerSampleTTest,
  TwoSampleTTest,
  WelchTTest,
} from './core/ttest/index.ts'
export { KurtosisTest, SkewnessTest, OneSampleKSTest, LeveneTest } from './core/nonparam/index.ts'
export { shapiroWilk as createShapiroWilk } from './core/nonparam/shapiro.ts'

import { KurtosisTest, SkewnessTest, OneSampleKSTest, LeveneTest } from './core/nonparam/index.ts'
import { shapiroWilk as create } from './core/nonparam/shapiro.ts'
import {
  OneSampleTTest,
  PeerSampleTTest,
  TwoSampleTTest,
  WelchTTest,
  type Alternative,
} from './core/ttest/index.ts'
import { vector, columns, checkAlpha, choice, groupCodes } from './validation.ts'

/**
 * Settings for one-sample, paired and independent-sample t-tests.
 *
 * 单样本、配对样本和独立样本 t 检验的选项。
 */
export interface TTestOptions {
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
   * Test direction relative to `mu`, two-sided by default.
   *
   * 相对于 `mu` 的检验方向，默认为双侧。
   */
  alternative?: Alternative
}

/**
 * Test the population mean against `mu` (default 0) using at least two observations.
 * `ci` gives the confidence interval for the population mean.
 *
 * 用至少两个观测值检验总体均值是否等于 `mu`（默认 0）。`ci` 是总体均值的置信区间。
 *
 * @param options - Hypothesized mean, test direction and significance level.
 *
 * 原假设下的均值、检验方向和显著性水平。
 */
export function oneSampleTTest(x: number[], { mu = 0, alpha, alternative }: TTestOptions = {}) {
  vector(x, 2)
  return new OneSampleTTest(x, mu, alternative, alpha)
}

/**
 * Test the mean of the paired differences `x[i] − y[i]` against `mu` (default 0).
 * Supply at least two pairs in matching order. The differences must vary.
 *
 * 检验配对差值 `x[i] − y[i]` 的均值是否等于 `mu`（默认 0）。
 * 两列按位置配对，至少需要两对观测，且差值不能全相同。
 *
 * @param options - Hypothesized mean difference, test direction and significance level.
 *
 * 原假设下的均值差、检验方向和显著性水平。
 */
export function pairedTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  columns([x, y], 2, 2)
  return new PeerSampleTTest(x, y, alternative, mu, alpha)
}

/**
 * Compare two independent means assuming equal variances. Each group needs at least two observations.
 * `meanDiff` is the mean of `x` minus the mean of `y`.
 *
 * 在方差相等的假设下比较两个独立组的均值。每组至少需要两个观测值。
 * `meanDiff` 是 `x` 组均值减去 `y` 组均值。
 *
 * @param options - Hypothesized mean difference, test direction and significance level.
 *
 * 原假设下的均值差、检验方向和显著性水平。
 */
export function independentTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  vector(x, 2)
  vector(y, 2)
  return new TwoSampleTTest(x, y, alternative, mu, alpha)
}

/**
 * Compare two independent means without assuming equal variances. Each group needs at least two observations.
 * `ci` gives the confidence interval for the mean difference (`x` minus `y`) using Welch–Satterthwaite degrees of freedom.
 *
 * 用 Welch t 检验比较两个独立组的均值，允许两组方差不同。每组至少需要两个观测值。
 * `ci` 是均值差（`x` 组减 `y` 组）的置信区间，自由度按 Welch–Satterthwaite 公式计算。
 *
 * @param options - Hypothesized mean difference, test direction and significance level.
 *
 * 原假设下的均值差、检验方向和显著性水平。
 */
export function welchTTest(
  x: number[],
  y: number[],
  { mu, alpha, alternative }: TTestOptions = {},
) {
  vector(x, 2)
  vector(y, 2)
  return new WelchTTest(x, y, alternative, mu, alpha)
}

/**
 * Compute the Shapiro–Wilk statistic and p-value for normality. Supply 3 to 5,000 observations with nonzero variance.
 *
 * 计算 Shapiro–Wilk 正态性检验的统计量和 p 值。需要 3 至 5,000 个观测值，且样本方差不能为零。
 */
export function shapiroWilk(x: number[]) {
  vector(x, 3)
  return create()(x)
}

/**
 * Test normality with the Lilliefors correction for estimating the mean and standard deviation
 * from the sample. Supply at least five observations with nonzero variance.
 *
 * 用样本估计均值和标准差时，采用 Lilliefors 校正的 Kolmogorov–Smirnov 检验判断正态性。
 * 至少需要五个观测值，且样本方差不能为零。
 */
export function kolmogorovSmirnov(x: number[], alpha = 0.05) {
  checkAlpha(alpha)
  vector(x, 3)
  return new OneSampleKSTest(x, alpha)
}

/**
 * Test for zero skewness using a two-sided z test. Supply at least four observations with nonzero variance.
 *
 * 用双侧 z 检验判断偏度是否为零。至少需要四个观测值，且样本方差不能为零。
 */
export function skewnessTest(x: number[]) {
  vector(x, 3)
  return new SkewnessTest(x)
}

/**
 * Test for zero excess kurtosis using a two-sided z test. Supply at least four observations with nonzero variance.
 *
 * 用双侧 z 检验判断超额峰度是否为零。至少需要四个观测值，且样本方差不能为零。
 */
export function kurtosisTest(x: number[]) {
  vector(x, 4)
  return new KurtosisTest(x)
}

/**
 * Test for equal variances across groups with at least two observations each.
 * Use `'median'` to measure absolute deviations from each group’s median instead of its mean.
 *
 * 检验各组的方差是否相等。每组至少需要两个观测值。
 * 默认计算各观测值与组内均值的绝对离差，将 `center` 设为 `'median'` 可改用组内中位数。
 */
export function levene(
  values: number[],
  groups: (string | number)[],
  center: 'mean' | 'median' = 'mean',
) {
  vector(values, 2)
  groupCodes(groups, values.length)
  choice(center, ['mean', 'median'])
  return new LeveneTest(values, groups, center)
}
