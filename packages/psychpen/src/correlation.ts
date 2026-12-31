/**
 * Measure linear and rank associations, adjust for covariates and compare independent correlations.
 *
 * 衡量线性相关和秩相关，控制协变量或比较独立组的相关系数。
 *
 * @module correlation
 */

export {
  pointBiserial,
  phiCorrelation,
  kendallW,
  type PointBiserialResult,
  type PhiCorrelationResult,
  type KendallWResult,
} from './associationShortcuts.ts'
export {
  kendallSample,
  kendallRanks,
  kendall,
  type KendallResult,
} from './core/correlation/kendall.ts'
export { pearsonSample, PearsonCorrTest } from './core/correlation/pearson.ts'
export { unitResidual } from './core/correlation/partial.ts'

import { sp } from './core/base.ts'
import { unitResidual } from './core/correlation/partial.ts'
import { PearsonCorrTest } from './core/correlation/pearson.ts'
import { t2p, z2p } from './core/distribution/index.ts'
import { ranks, spearman as ranked } from './core/nonparam/rank.ts'
import { tx } from './locale.ts'
import { checkAlpha, columns } from './validation.ts'

/**
 * Compute Pearson’s `r` and the two-sided p-value for testing whether the population correlation is zero.
 *
 * 计算 Pearson 相关系数 `r`，并给出检验总体相关系数是否为零的双侧 p 值。
 *
 * @param x - First variable, with at least three finite observations and nonzero variance.
 *
 * 第一个变量，至少有三个有限观测值且须有变异。
 *
 * @param y - Nonconstant second variable, paired with `x` by position.
 *
 * 第二个变量，须有变异，与 `x` 逐项配对。
 *
 * @param alpha - Significance level in (0, 1) for the Fisher interval. Defaults to 0.05. With only three pairs, `ci` is `undefined`.
 *
 * Fisher 置信区间的显著性水平，取值在 (0, 1) 内，默认为 0.05。仅有三对观测时，`ci` 为 `undefined`。
 */
export function pearson(x: number[], y: number[], alpha = 0.05) {
  columns([x, y], 2, 3)
  checkAlpha(alpha)
  return new PearsonCorrTest(x, y, alpha)
}

/**
 * Compute Spearman’s ρ (`rho`) using average ranks for ties. The two-sided p-value is exact for up to nine pairs without ties.
 *
 * 计算 Spearman 秩相关系数 ρ（`rho`），并列值取平均秩。不超过九对且没有并列值时，返回精确的双侧 p 值。
 *
 * @param x - First variable, with at least three finite values and at least two distinct ranks.
 *
 * 第一个变量，至少有三个有限观测值，且至少有两个不同的秩。
 *
 * @param y - Nonconstant second variable, paired with `x` by position.
 *
 * 第二个变量，须有变异，与 `x` 逐项配对。
 */
export function spearman(x: number[], y: number[]) {
  columns([x, y], 2, 3)
  return ranked(ranks(x), ranks(y))
}

/**
 * Test partial correlation using residuals after adjusting for the same controls.
 *
 * 用剔除相同控制变量后的残差检验偏相关。
 *
 * @param first - Centered residuals of the first variable, scaled to unit length.
 *
 * 第一个变量的残差，须已中心化并归一化为单位长度。
 *
 * @param second - Unit-length centered residuals of the second variable, in matching row order.
 *
 * 第二个变量的残差，须按相同行序排列，已中心化且长度为 1。
 *
 * @param df - Degrees of freedom, n − k − 2 for n observations and k controls. Must be at least 1.
 *
 * 自由度。n 条观测、k 个控制变量时取 n − k − 2，至少为 1。
 *
 * @returns Partial r, the two-sided t test and a 95% Fisher interval. Both bounds are `NaN` when `df` is 1.
 *
 * 偏相关系数、双侧 t 检验结果和 95% Fisher 置信区间。自由度为 1 时，区间上下限均为 `NaN`。
 */
export function partialTest(first: Float64Array, second: Float64Array, df: number) {
  if (df < 1 || first.length !== second.length)
    throw new RangeError(tx('请检查自由度与样本量', 'Check degrees of freedom and sample size'))
  const width = df > 1 ? 1.959963984540054 / Math.sqrt(df - 1) : NaN
  const r = Math.min(1, Math.max(-1, sp(first, second, [0, 0])))
  const z = Math.atanh(r)
  const t = r * Math.sqrt(df / (1 - r * r))
  const ci: [number, number] = [Math.tanh(z - width), Math.tanh(z + width)]
  return { r, t, df, p: t2p(t, df), ci }
}

/**
 * Measure the correlation between two variables after adjusting both for the same controls.
 *
 * 控制相同的变量后，计算两个变量的偏相关系数。
 *
 * @param x - First variable. With k controls, provide at least k + 3 complete observations.
 *
 * 第一个变量。控制 k 个变量时，至少需要 k + 3 条完整观测。
 *
 * @param y - Second variable in the same row order. Both variables must retain variation after adjustment.
 *
 * 按相同行序排列的第二个变量。两个变量在控制后均须保留变异。
 *
 * @param controls - One or more control columns aligned with `x` and `y`. Exclude constant or collinear columns.
 *
 * 与 `x`、`y` 行序一致的控制变量，每个变量一列，至少一列。排除常数列和共线列。
 *
 * @returns Partial r, a two-sided t test and a 95% Fisher interval. Both bounds are `NaN` with exactly k + 3 observations.
 *
 * 偏相关系数、双侧 t 检验结果和 95% Fisher 置信区间。恰有 k + 3 条观测时，区间上下限均为 `NaN`。
 */
export function partialCorrelation(x: number[], y: number[], controls: number[][]) {
  const n = columns([x, y, ...controls], 3, controls.length + 3)
  const basis: Float64Array[] = []
  for (const control of controls) {
    const v = new Float64Array(control)
    unitResidual(v, basis, true)
    basis.push(v)
  }
  const a = new Float64Array(x),
    b = new Float64Array(y)
  unitResidual(a, basis, false)
  unitResidual(b, basis, false)
  return partialTest(a, b, n - controls.length - 2)
}

/**
 * Compare Pearson correlations in two independent groups using Fisher’s z. Neither correlation may equal ±1.
 *
 * 用 Fisher z 变换比较两个独立组的 Pearson 相关系数。任一组的相关系数均不能等于 ±1。
 *
 * @param first - Two columns for the first group, with at least four paired observations.
 *
 * 第一组的两列数据，至少需要四对观测。
 *
 * @param second - Two columns for the second group, with at least four pairs. Group sizes may differ.
 *
 * 第二组的两列数据，至少需要四对观测。两组样本量可以不同。
 *
 * @returns The two correlations, their difference (first minus second), z and a two-sided p-value.
 *
 * 两组的相关系数、相关系数之差（第一组减第二组）、z 和双侧 p 值。
 */
export function compareCorrelations(first: [number[], number[]], second: [number[], number[]]) {
  const groups = [first, second].map(([x, y]) => {
    if (x.length < 4)
      throw new RangeError(
        tx('每个独立组至少需要四对数据', 'Each independent group needs at least four pairs.'),
      )
    const { r } = pearson(x, y)
    if (!(Math.abs(r) < 1))
      throw new RangeError(
        tx('完全相关时无法作 Fisher z 比较', 'Fisher’s z is undefined for perfect correlations.'),
      )
    return { n: x.length, r, z: Math.atanh(r) }
  })
  const [a, b] = groups
  const z = (a.z - b.z) / Math.sqrt(1 / (a.n - 3) + 1 / (b.n - 3))
  return { groups, difference: a.r - b.r, z, p: 2 * z2p(-Math.abs(z)) }
}
