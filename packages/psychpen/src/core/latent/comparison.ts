import { cholesky } from '../matrix.ts'
import type { Estimator } from './data.ts'
import { likelihoodDifference } from './measures.ts'
import type { Design } from './model.ts'
import type { fitNormal } from './normal.ts'
import { ordinalDifference, type fitOrdinal } from './weighted.ts'

type Fit = ReturnType<typeof fitNormal> | ReturnType<typeof fitOrdinal>

/**
 * Pairwise changes from the first model to the second, with a difference test when applicable.
 *
 * 从第一个模型到第二个模型的指标变化，条件允许时给出差异检验。
 *
 * @inline
 */
type Comparison = {
  /**
   * Name of the model with fewer degrees of freedom. Ties follow input order.
   *
   * 自由度较小的模型名。自由度相同时按输入顺序排列。
   */
  first: string
  /**
   * Name of the other model. Changes equal its indices minus those of the first model.
   *
   * 另一模型的名称。各项变化量均为此模型的指标减去第一个模型的指标。
   */
  second: string
  /**
   * Whether the second model preserves the first model's constraints and adds restrictions.
   *
   * 第二个模型是否保留第一个模型的全部约束并增加限制。
   */
  nested: boolean
  /**
   * Reason for omitting the difference test, including unconfirmed nesting or an invalid correction.
   *
   * 未提供差异检验的原因，例如无法确认嵌套关系或校正无效。
   */
  reason?:
    | 'different-structure'
    | 'equal-df'
    | 'not-nested'
    | 'boundary'
    | 'improper'
    | 'unidentified'
    | 'invalid-correction'
    | 'worse-fit'
  /**
   * ML likelihood ratio, MLR scaled difference or WLSMV scaled and shifted difference.
   *
   * ML 似然比检验、MLR 缩放差异检验或 WLSMV 缩放平移差异检验。
   */
  method?: Estimator
  /**
   * Difference test statistic on the chi-square scale.
   *
   * 差异检验的卡方统计量。
   */
  chi?: number
  /**
   * Degrees of freedom of the difference test.
   *
   * 差异检验的自由度。
   */
  df?: number
  /**
   * Upper-tail probability under the additional restrictions.
   *
   * 新增约束成立时的上尾概率。
   */
  p?: number
  /**
   * Change in comparative fit index.
   *
   * 比较拟合指数的变化。
   */
  deltaCfi: number
  /**
   * Change in Tucker–Lewis index.
   *
   * Tucker–Lewis 指数的变化。
   */
  deltaTli: number
  /**
   * Change in root mean square error of approximation.
   *
   * 近似误差均方根的变化。
   */
  deltaRmsea: number
  /**
   * Change in standardized root mean square residual.
   *
   * 标准化残差均方根的变化。
   */
  deltaSrmr: number
  /**
   * Change in Akaike information criterion for ML or MLR.
   *
   * ML 或 MLR 的赤池信息准则变化。
   */
  deltaAic?: number
  /**
   * Change in Bayesian information criterion for ML or MLR.
   *
   * ML 或 MLR 的贝叶斯信息准则变化。
   */
  deltaBic?: number
}

// Parameter IDs are local to each fit. Align latent nodes by name and preserve cut indices.
function restrictions(group: Design, factors: string[], order: string[]) {
  const node = (i: number) => (i < group.p ? i : group.p + order.indexOf(factors[i - group.p]))
  const result = new Map<string, string>()
  for (const { kind, i, j, id, value } of group.parameters) {
    let a = node(i)
    let b = kind === 'path' || kind === 'residual' ? node(j) : j
    if (kind === 'residual' && a > b) [a, b] = [b, a]
    result.set([kind, a, b].join('/'), id < 0 ? '=' + value : String(id))
  }
  return result
}

// An omitted path, covariance or mean is fixed at zero. Every free ID in the
// larger model must map to just one free ID or fixed value in the smaller one.
function contains(first: Map<string, string>, second: Map<string, string>) {
  const shared = new Map<string, string>()
  for (const [key, source] of first) {
    const target = second.get(key) ?? '=0'
    if (source.startsWith('=')) {
      if (target !== source) return false
    } else {
      if (shared.has(source) && shared.get(source) !== target) return false
      shared.set(source, target)
    }
  }
  for (const [key, target] of second) if (!first.has(key) && target !== '=0') return false
  return true
}

function boundary(fit: Fit) {
  const { cov, residual } = fit.fits[0]
  return (
    residual.some((row, i) => row[i] >= 0 && row[i] <= 1e-12 * cov[i][i]) ||
    (fit.proper && !cholesky(residual, 1e-12))
  )
}

function difference(first: Fit, second: Fit) {
  if ('deltas' in first && 'deltas' in second) {
    try {
      return ordinalDifference(first, second)
    } catch (error) {
      // A singular projection can prevent the adjustment even when both fits succeeded.
      if (!(error instanceof Error) || error.constructor !== Error) throw error
      return
    }
  }
  return likelihoodDifference(first.test, second.test)
}

export function pairwise(
  fits: Fit[],
  names: string[],
  estimator: Estimator,
  factors: string[][],
  identified: boolean[],
  constraints: (Readonly<Record<string, string>> | undefined)[] = [],
) {
  const comparisons: Comparison[] = []
  if (fits.length < 2) return comparisons
  const terms = fits.map((fit, i) =>
    restrictions(fit.model.groups[0], factors[i], factors[i].toSorted()),
  )
  const boundaries = fits.map(boundary)
  function compare(i: number, j: number): Comparison {
    const first = fits[i],
      second = fits[j]
    const delta = (k: number) => second.stats[k] - first.stats[k]
    const changes = {
      first: names[i],
      second: names[j],
      deltaCfi: delta(3),
      deltaTli: delta(4),
      deltaRmsea: delta(5),
      deltaSrmr: delta(8),
      ...(estimator === 'WLSMV' ? {} : { deltaAic: delta(9), deltaBic: delta(10) }),
    }
    if (
      first.model.meanStructure !== second.model.meanStructure ||
      factors[i].length !== factors[j].length ||
      factors[i].some((f) => !factors[j].includes(f))
    )
      return { ...changes, nested: false, reason: 'different-structure' }
    if (first.test.df === second.test.df) return { ...changes, nested: false, reason: 'equal-df' }
    // Matching parameter IDs alone cannot certify preservation of an expression.
    // Require the same labels in the same positions for the less restrictive rules.
    const rules = Object.entries(constraints[i] ?? {})
    if (rules.length) {
      const target = constraints[j]
      const a = first.model.groups[0].parameters,
        b = second.model.groups[0].parameters
      if (
        !target ||
        rules.some(([name, text]) => target[name] !== text) ||
        a.length !== b.length ||
        factors[i].some((f, k) => f !== factors[j][k]) ||
        a.some(
          ({ kind, i: row, j: col, label }, k) =>
            b[k].kind !== kind || b[k].i !== row || b[k].j !== col || b[k].label !== label,
        )
      )
        return { ...changes, nested: false, reason: 'not-nested' }
    }
    if (!contains(terms[i], terms[j])) return { ...changes, nested: false, reason: 'not-nested' }
    const nested = { ...changes, nested: true }
    if (!identified[i] || !identified[j]) return { ...nested, reason: 'unidentified' }
    if (boundaries[i] || boundaries[j]) return { ...nested, reason: 'boundary' }
    if (!first.proper || !second.proper) return { ...nested, reason: 'improper' }
    if (first.test.raw - second.test.raw > 1e-10 * Math.max(1, first.test.raw))
      return { ...nested, reason: 'worse-fit' }
    if (!Number.isFinite(first.test.chi) || !Number.isFinite(second.test.chi))
      return { ...nested, reason: 'invalid-correction' }
    const test = difference(first, second)
    if (!test || !test.every(Number.isFinite) || test[0] < 0)
      return { ...nested, reason: 'invalid-correction' }
    const [chi, df, p] = test
    return { ...nested, method: estimator, chi, df, p }
  }
  for (let i = 0; i < fits.length; i++)
    for (let j = i + 1; j < fits.length; j++)
      comparisons.push(fits[i].test.df <= fits[j].test.df ? compare(i, j) : compare(j, i))
  return comparisons
}
