/**
 * Test means, variances and distributional assumptions for numeric samples.
 *
 * 检验数值样本的均值、方差和分布假设。
 *
 * @module tests
 */

export {
  independentPermutationTest,
  pairedPermutationTest,
  correlationPermutationTest,
  permutationDefaults,
  type PermutationOptions,
  type PermutationResult,
} from './permutation.ts'
export {
  summaryAnalysis,
  type SummaryInput,
  type SummaryResult,
  type SummarySample,
  type SummaryZSample,
} from './summary.ts'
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
 * Use a one-sample t-test to compare a population mean with `mu`.
 *
 * 用单样本 t 检验比较总体均值与假设值 `mu`。
 *
 * @param x - At least two finite observations with positive sample variance.
 *
 * 至少两个有限观测值，样本方差须为正。
 *
 * @param options - Hypothesized mean (default 0), test direction and significance level.
 *
 * 原假设下的均值（默认 0）、检验方向和显著性水平。
 *
 * @returns The t-test result, including the confidence interval `ci` for the population mean.
 *
 * t 检验结果，含总体均值的置信区间 `ci`。
 */
export function oneSampleTTest(x: number[], { mu = 0, alpha, alternative }: TTestOptions = {}) {
  vector(x, 2)
  return new OneSampleTTest(x, mu, alternative, alpha)
}

/**
 * Test the mean of paired differences `x[i] − y[i]` against `mu`.
 *
 * 用配对 t 检验比较配对差值 `x[i] − y[i]` 的均值与假设值 `mu`。
 *
 * @param x - First measurement in each of at least two pairs.
 *
 * 每对的第一次测量值，至少两对。
 *
 * @param y - Second measurements in matching order. The paired differences must vary.
 *
 * 按相同顺序排列的第二次测量值。配对差值不能全相同。
 *
 * @param options - Hypothesized mean difference (default 0), test direction and significance level.
 *
 * 原假设下的均值差（默认 0）、检验方向和显著性水平。
 *
 * @returns The t-test result, including the mean paired difference `meanDiff` and its confidence interval `ci`.
 *
 * t 检验结果，含配对差值的均值 `meanDiff` 及其置信区间 `ci`。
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
 * Compare two independent means with a pooled variance estimate, assuming equal population variances.
 *
 * 在总体方差相等的假设下，用合并方差估计比较两个独立组的均值。
 *
 * @param x - At least two observations from the first group.
 *
 * 第一组的观测值，至少两个。
 *
 * @param y - At least two observations from the second group.
 *
 * 第二组的观测值，至少两个。
 *
 * @param options - Hypothesized mean difference (default 0), test direction and significance level.
 *
 * 原假设下的均值差（默认 0）、检验方向和显著性水平。
 *
 * @returns The t-test result, including `meanDiff` (mean of `x` minus mean of `y`) and its confidence
 * interval `ci`.
 *
 * t 检验结果，含均值差 `meanDiff`（`x` 组均值减去 `y` 组均值）及其置信区间 `ci`。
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
 * Compare two independent means without assuming equal variances.
 *
 * 用 Welch t 检验比较两个独立组的均值，允许两组方差不同。
 *
 * @param x - At least two observations from the first group.
 *
 * 第一组的观测值，至少两个。
 *
 * @param y - At least two observations from the second group.
 *
 * 第二组的观测值，至少两个。
 *
 * @param options - Hypothesized mean difference (default 0), test direction and significance level.
 *
 * 原假设下的均值差（默认 0）、检验方向和显著性水平。
 *
 * @returns Welch–Satterthwaite degrees of freedom and the test of the mean difference (`x` minus `y`),
 * including its confidence interval `ci`.
 *
 * Welch–Satterthwaite 近似自由度、均值差（`x` 组减 `y` 组）的检验结果及置信区间 `ci`。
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
 * Assess normality with the Shapiro–Wilk statistic.
 *
 * 用 Shapiro–Wilk 检验判断正态性。
 *
 * @param x - 3 to 5,000 finite observations with at least two distinct values.
 *
 * 3 至 5,000 个有限观测值，且不能全部相同。
 *
 * @returns The W statistic (`w`) and its p-value (`p`).
 *
 * W 统计量（`w`）及其 p 值（`p`）。
 */
export function shapiroWilk(x: number[]) {
  vector(x, 3)
  return create()(x)
}

/**
 * Test normality with the Lilliefors correction for estimating the mean and standard deviation from the sample.
 *
 * 用样本估计均值和标准差时，采用 Lilliefors 校正的 Kolmogorov–Smirnov 检验判断正态性。
 *
 * @param x - At least five finite observations with positive sample variance.
 *
 * 至少五个有限观测值，样本方差须为正。
 *
 * @param alpha - Significance level for the critical value of D, in (0, 1). Defaults to 0.05.
 *
 * 计算 D 的临界值所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
 *
 * @returns The distance `d` from the fitted normal distribution, approximate p-value and decision (`rejected`).
 *
 * 经验分布与拟合正态分布的最大距离 `d`、近似 p 值和是否拒绝正态性假设的标记 `rejected`。
 */
export function kolmogorovSmirnov(x: number[], alpha = 0.05) {
  checkAlpha(alpha)
  vector(x, 3)
  return new OneSampleKSTest(x, alpha)
}

/**
 * Test for zero skewness using a two-sided z test.
 *
 * 用双侧 z 检验判断偏度是否为零。
 *
 * @param x - At least four finite observations with positive sample variance.
 *
 * 至少四个有限观测值，样本方差须为正。
 *
 * @returns Sample skewness, z statistic and two-sided p-value.
 *
 * 样本偏度、z 统计量和双侧 p 值。
 */
export function skewnessTest(x: number[]) {
  vector(x, 3)
  return new SkewnessTest(x)
}

/**
 * Test for zero excess kurtosis using a two-sided z test.
 *
 * 用双侧 z 检验判断超额峰度是否为零。
 *
 * @param x - At least four finite observations with positive sample variance.
 *
 * 至少四个有限观测值，样本方差须为正。
 *
 * @returns Sample excess kurtosis (`kurtosis`), z statistic and two-sided p-value.
 *
 * 样本超额峰度（`kurtosis`）、z 统计量和双侧 p 值。
 */
export function kurtosisTest(x: number[]) {
  vector(x, 4)
  return new KurtosisTest(x)
}

/**
 * Test for equal group variances by comparing mean absolute deviations.
 *
 * 用 Levene 检验比较各组的平均绝对离差，判断方差是否相等。
 *
 * @param values - At least two finite observations per group. Absolute deviations must vary within at
 * least one group.
 *
 * 每组至少两个有限观测值。至少一组的绝对离差须有组内变异。
 *
 * @param groups - One label per observation identifying at least two groups.
 *
 * 与观测值一一对应的组别标签，至少分成两组。
 *
 * @param center - Group mean (`'mean'`, default) or median (`'median'`) for calculating absolute deviations.
 *
 * 计算绝对离差所用的组内均值（默认 `'mean'`）或中位数（`'median'`）。
 *
 * @returns Levene’s W statistic, its F-test p-value and summaries by group.
 *
 * Levene 检验的 W 统计量、F 检验的 p 值及各组描述统计量。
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
