export * from './core/correlation/pearson.ts'
export * from './core/correlation/partial.ts'

import { sp } from './core/base.ts'
import { unitResidual } from './core/correlation/partial.ts'
import { PearsonCorrTest } from './core/correlation/pearson.ts'
import { t2p, z2p } from './core/distribution/index.ts'
import { ranks, spearman as ranked } from './core/nonparam/rank.ts'
import { tx } from './locale.ts'
import { checkAlpha, columns } from './validation.ts'

/**
 * Pearson’s r with a two-sided t test. The Fisher confidence interval requires n ≥ 4.
 * 报告 Pearson 相关系数和双侧 t 检验结果。Fisher 置信区间要求 n ≥ 4。
 */
export function pearson(x: number[], y: number[], alpha = 0.05) {
  columns([x, y], 2, 3)
  checkAlpha(alpha)
  return new PearsonCorrTest(x, y, alpha)
}

/**
 * Spearman’s ρ uses average ranks for ties. The two-sided p-value is exact for n ≤ 9 without ties.
 * Spearman 秩相关对并列值取平均秩。无并列且 n ≤ 9 时给出精确双侧 p 值。
 */
export function spearman(x: number[], y: number[]) {
  columns([x, y], 2, 3)
  return ranked(ranks(x), ranks(y))
}

/**
 * Test partial correlation using unit-length residuals from the same set of controls.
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
 * Compare independent correlations using Fisher’s z. The difference is the first r minus the second.
 * 用 Fisher z 变换比较两独立组的相关系数。差值为第一组的 r 减去第二组的 r。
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
