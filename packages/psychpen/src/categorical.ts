/**
 * Summarize category counts and test proportions, goodness of fit and associations in contingency tables.
 *
 * 汇总分类频数，检验比例、拟合优度和列联表中的变量关联。
 *
 * @module categorical
 */

export {
  twoProportionTest,
  type TwoProportionOptions,
  type TwoProportionResult,
} from './core/nonparam/proportions.ts'
export { binomialTest, type BinomialTestResult } from './core/nonparam/binomial.ts'
export { mcnemar } from './core/nonparam/mcnemar.ts'

import { sum } from './core/base.ts'
import { c2p } from './core/distribution/c.ts'
import { p2z } from './core/distribution/z.ts'
import { fisherExact } from './core/nonparam/rank.ts'
import { tx } from './locale.ts'
import { countTotal, tableTotal } from './validation.ts'

export { countTotal } from './validation.ts'

/**
 * Return a `Map` of category counts in order of first appearance.
 * Each observation counts once unless you supply a nonnegative integer frequency for each value.
 *
 * 按类别首次出现的顺序返回各类别的频数表（`Map`）。
 * 默认每个观测值计一次。若数据已经汇总，可用非负整数指定每个值出现的次数。
 */
export function frequencies<T extends string | number>(values: readonly T[], weights?: number[]) {
  if (!values.length || (weights && weights.length !== values.length))
    throw new RangeError(tx('每个类别值须对应一个频数', 'Supply one frequency per observation'))
  if (weights) countTotal(weights)
  const counts = new Map<T, number>()
  values.forEach((value, i) => {
    counts.set(value, (counts.get(value) ?? 0) + (weights?.[i] ?? 1))
  })
  return counts
}

/**
 * Test whether observed counts follow the expected proportions using Pearson’s chi-square test.
 * Supply a positive weight for each category or omit the weights for equal proportions.
 *
 * 用 Pearson 卡方检验判断各类别的观测频数是否符合预期比例。
 * 每个类别的期望权重须为正数，省略权重时各类别的期望比例相同。
 */
export function goodnessOfFit(observed: number[], weights?: number[]) {
  if (observed.length < 2)
    throw new RangeError(
      tx('拟合优度检验至少需要两个类别', 'Goodness of fit requires at least two categories.'),
    )
  const n = countTotal(observed)
  if (
    weights &&
    (weights.length !== observed.length || weights.some((v) => !Number.isFinite(v) || v <= 0))
  )
    throw new RangeError(
      tx('每个类别需要一个正的期望权重', 'Supply a positive expected weight for each category'),
    )
  const total = weights ? sum(weights) : observed.length
  const target = observed.map((_, i) => n * ((weights?.[i] ?? 1) / total))
  if (target.some((v) => !(v > 0)))
    throw new Error(tx('请检查期望权重的量纲', 'Check the scale of the expected weights.'))
  const residuals = target.map((e, i) => (observed[i] - e) / Math.sqrt(e))
  const chi = sum(residuals.map((r) => r ** 2)),
    df = observed.length - 1
  return {
    n,
    expected: target,
    residuals,
    chiSquare: chi,
    df,
    p: c2p(chi, df),
    w: Math.sqrt(chi / n),
  }
}

/**
 * Test independence in a contingency table using Pearson’s chi-square test without continuity correction.
 * Remove rows and columns with zero totals. For 2 × 2 tables, `association` includes φ and Fisher’s two-sided
 * exact p-value. The odds ratio requires positive counts in all four cells.
 *
 * 用 Pearson 卡方检验判断列联表中的两个变量是否独立，不做连续性校正。
 * 请先删除总频数为零的行和列。对于 2 × 2 表，`association` 还给出 φ 系数和 Fisher 精确检验的双侧 p 值。
 * 四格频数都大于零时才返回优势比。
 */
export function chiSquare(observed: number[][]) {
  const n = tableTotal(observed)
  const r = observed.length,
    c = observed[0].length
  const byRow = observed.map(sum),
    byColumn = observed[0].map((_, j) => sum(observed.map((v) => v[j])))
  if ([...byRow, ...byColumn].includes(0))
    throw new Error(
      tx(
        '存在总频数为零的整行或整列，请删除相应的空类别',
        'Remove empty categories with zero row or column totals.',
      ),
    )
  const expected = byRow.map((x) => byColumn.map((y) => (x * y) / n))
  const chi = sum(expected.map((v, i) => sum(v.map((e, j) => (observed[i][j] - e) ** 2 / e))))
  const df = (r - 1) * (c - 1)
  let oddsRatio: { estimate: number; ci: [number, number] } | undefined
  let association: { phi: number; fisherP: number; oddsRatio?: typeof oddsRatio } | undefined
  if (r === 2 && c === 2) {
    const [[x, y], [z, t]] = observed
    if (Math.min(x, y, z, t) > 0) {
      const log = Math.log((x * t) / (y * z)),
        d = p2z(0.975) * Math.sqrt(1 / x + 1 / y + 1 / z + 1 / t)
      oddsRatio = { estimate: Math.exp(log), ci: [Math.exp(log - d), Math.exp(log + d)] }
    }
    const phi = (x * t - y * z) / Math.sqrt(byRow[0] * byRow[1] * byColumn[0] * byColumn[1])
    association = { phi, fisherP: fisherExact(observed), oddsRatio }
  }
  return {
    n,
    byRow,
    byColumn,
    expected,
    chiSquare: chi,
    df,
    p: c2p(chi, df),
    cramersV: Math.sqrt(chi / (n * Math.min(r - 1, c - 1))),
    association,
  }
}
