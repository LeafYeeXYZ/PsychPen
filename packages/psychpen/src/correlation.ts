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
 * Pair `x[i]` with `y[i]`. Supply at least three complete pairs with variation in both columns.
 * With three pairs, `ci` is `undefined`. With four or more, it gives the Fisher confidence interval (95% by default).
 *
 * 计算 Pearson 相关系数 `r`，并给出检验总体相关系数是否为零的双侧 `p` 值。
 * `x[i]` 与 `y[i]` 配成一对，至少需要三对完整观测，两列都要有变异。
 * 只有三对时，`ci` 为 `undefined`。有四对及以上时，`ci` 给出基于 Fisher 变换的置信区间（默认 95%）。
 */
export function pearson(x: number[], y: number[], alpha = 0.05) {
  columns([x, y], 2, 3)
  checkAlpha(alpha)
  return new PearsonCorrTest(x, y, alpha)
}

/**
 * Compute Spearman’s ρ (`rho`) from at least three pairs, assigning average ranks to ties.
 * The two-sided p-value is exact for up to nine pairs without ties.
 *
 * 用至少三对观测计算 Spearman 秩相关系数 ρ（`rho`），并列值取平均秩。
 * 不超过九对且没有并列值时，返回精确的双侧 p 值。
 */
export function spearman(x: number[], y: number[]) {
  columns([x, y], 2, 3)
  return ranked(ranks(x), ranks(y))
}

/**
 * Test partial correlation using unit-length residuals from the same set of controls.
 *
 * 用剔除相同控制变量后归一化为单位长度的残差向量检验偏相关。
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
 * Measure the correlation between `x` and `y` after adjusting both for the same variables.
 * Supply one column per control in matching row order. For k controls, use at least k + 3 observations.
 *
 * 控制相同的变量后，计算 `x` 和 `y` 的偏相关系数。
 * 每个控制变量占一列，各列观测顺序须一致。控制 k 个变量时，至少需要 k + 3 条观测。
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
 * Compare Pearson correlations in two independent groups using Fisher’s z.
 * Pass two columns per group, with at least four paired observations and a correlation strictly between −1 and 1.
 * `difference` is the first group’s correlation minus the second’s.
 *
 * 用 Fisher z 变换比较两个独立组的 Pearson 相关系数。
 * 每组传入两列数据，至少需要四对观测，且相关系数不能等于 ±1。
 * `difference` 是第一组的相关系数减去第二组的相关系数。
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
