/**
 * Summarize category counts and test proportions, goodness of fit and associations in contingency tables.
 *
 * 汇总分类频数，检验比例、拟合优度和列联表中的变量关联。
 *
 * @module categorical
 */

export {
  signalDetection,
  type SignalDetectionCounts,
  type SignalDetectionCorrection,
  type SignalDetectionResult,
} from './core/nonparam/signalDetection.ts'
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
 * Treatment contrasts for a single categorical variable.
 *
 * 单个分类变量的参照组虚拟编码。
 */
export interface DummyCoding {
  /**
   * Category coded zero in every column.
   *
   * 在所有列中编码为 0 的参照组。
   */
  reference: string
  /**
   * Nonmissing counts keyed by category in order of first appearance.
   *
   * 各类别的有效频数，按首次出现顺序排列。
   */
  counts: Map<string, number>
  /**
   * One column per nonreference category in input row order. Membership is 1, other observed categories are 0 and missing values are undefined.
   *
   * 每个非参照类别对应一列，保留原行序。属于该类别记为 1，其他有效类别记为 0，缺失记为 undefined。
   */
  columns: Map<string, (0 | 1 | undefined)[]>
}

/**
 * Create one fewer indicator than the number of observed categories.
 *
 * 生成虚拟变量，列数比有效类别数少一。
 *
 * @param values - Category labels. Numbers match their string representations. Null, undefined and blank strings are missing.
 *
 * 类别标签。数值与其字符串形式视为同一类别。null、undefined 和空白字符串视为缺失。
 * @param reference - Observed category to omit. Defaults to the first nonmissing category.
 *
 * 不单独生成列的参照组，默认为首个非缺失类别。
 * @returns The reference, category counts and indicator columns in order of first appearance.
 *
 * 参照组、各类别频数及按首次出现顺序排列的虚拟变量列。
 * @throws RangeError for invalid labels, fewer than two categories, an absent reference or more than 5 million output cells.
 *
 * 标签无效、有效类别不足两个、参照组不存在或输出超过 500 万个单元格时抛出 RangeError。
 */
export function dummyCode(
  values: readonly (string | number | null | undefined)[],
  reference?: string | number,
): DummyCoding {
  const counts = new Map<string, number>()
  const labels = Array.from(values, (value) => {
    if (value == null || (typeof value === 'string' && !value.trim())) return undefined
    if (typeof value !== 'string' && !Number.isFinite(value))
      throw new RangeError(
        tx('类别须为文本或有限数值', 'Categories must be text or finite numbers.'),
      )
    const label = String(value)
    counts.set(label, (counts.get(label) ?? 0) + 1)
    return label
  })
  if (counts.size < 2)
    throw new RangeError(
      tx('虚拟编码至少需要两个有效类别', 'Dummy coding requires at least two observed categories.'),
    )
  const base = reference === undefined ? counts.keys().next().value : String(reference)
  if (
    base === undefined ||
    !counts.has(base) ||
    (typeof reference !== 'string' && reference !== undefined && !Number.isFinite(reference))
  )
    throw new RangeError(
      tx('请选择有效类别作为参照组', 'Choose an observed category as the reference.'),
    )
  if (values.length * (counts.size - 1) > 5_000_000)
    throw new RangeError(
      tx(
        '虚拟变量超过 500 万个单元格，请减少类别',
        'Dummy columns exceed 5 million cells. Reduce the number of categories.',
      ),
    )
  const columns: DummyCoding['columns'] = new Map()
  for (const label of counts.keys()) {
    if (label === base) continue
    columns.set(
      label,
      labels.map((value) => (value === undefined ? undefined : value === label ? 1 : 0)),
    )
  }
  return { reference: base, counts, columns }
}

/**
 * Return a `Map` of category counts in order of first appearance.
 *
 * 按类别首次出现的顺序返回各类别的频数表（`Map`）。
 *
 * @typeParam T - String or numeric category labels, preserved as map keys.
 *
 * 字符串或数值类别标签，原样用作频数表的键。
 * @param values - Nonempty list of labels. Repeated labels share one count.
 *
 * 非空类别标签列表。相同标签的频数合并计算。
 * @param weights - One nonnegative integer frequency per label, with a positive total. Defaults to one per entry.
 *
 * 每个标签对应一个非负整数频数，总频数须为正。省略时每项计一次。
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
 *
 * 用 Pearson 卡方检验判断各类别的观测频数是否符合预期比例。
 *
 * @param observed - Nonnegative integer counts for at least two categories, with a positive total.
 *
 * 至少两个类别的非负整数频数，总频数须为正。
 * @param weights - Positive relative weights in category order. Omit for equal expected proportions.
 *
 * 按类别顺序给出正的相对权重。省略时各类别的期望比例相同。
 * @returns Expected counts, Pearson residuals, the χ² test and Cohen’s w.
 *
 * 期望频数、Pearson 残差、χ² 检验结果和 Cohen’s w 效应量。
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
 *
 * 用 Pearson 卡方检验判断列联表中的两个变量是否独立，不做连续性校正。
 *
 * @param observed - Rectangular table of nonnegative integer counts with at least two rows and two columns.
 * Remove rows and columns with zero totals.
 *
 * 至少两行两列的矩形频数表，每格为非负整数。请先删除总频数为零的行和列。
 * @returns The χ² test and Cramér’s V. For 2 × 2 tables, `association` also gives φ and Fisher’s two-sided
 * exact p-value. The odds ratio requires positive counts in all four cells.
 *
 * χ² 检验结果和 Cramér’s V。对于 2 × 2 表，`association` 还给出 φ 系数和 Fisher 精确检验的双侧 p 值。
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
