import { adjustPValues, type Correction } from '../../distributions.ts'
import { tx } from '../../locale.ts'
import { checkpoint, type Group } from '../../validation.ts'
import { basis, hypothesis } from './contrasts.ts'
import { design, grid, terms, type Factor } from './design.ts'
import { axes, estimates } from './marginalMeans.ts'
import { stratum } from './multiRepeated.ts'

/**
 * Marginal means, simple effects and multiple comparisons for factorial ANOVA.
 *
 * 析因方差分析的边际均值、简单效应与多重比较选项。
 */
export interface FactorialOptions {
  /**
   * Factors retained in the marginal means. Defaults to all factors.
   *
   * 计算边际均值时保留的因素，默认保留全部因素。
   */
  marginal?: string[]
  /**
   * Test a term at each combination of the conditioning factors.
   *
   * 在固定因素的各水平组合下检验指定效应。
   */
  simple?: {
    /**
     * One factor name for a simple effect or several for a simple interaction.
     *
     * 检验简单效应时指定一个因素名，检验简单交互作用时指定多个因素名。
     */
    test: string[]
    /**
     * Factors held fixed at each level combination. Exclude factors in `test`.
     *
     * 在每种水平组合下保持不变的因素，不能与 `test` 中的因素重复。
     */
    by: string[]
  }
  /**
   * Adjust simple tests together and pairs within each slice. Defaults to Holm’s method.
   *
   * 对简单效应整体校正，在各固定组合内分别校正两两比较。默认用 Holm 法。
   */
  correction?: Correction
  /**
   * Additional dimensions for plotted marginal means.
   *
   * 绘图所需的边际均值维度。
   */
  plot?: string[]
}

/**
 * Measurements and factor labels for a repeated-measures or mixed design.
 *
 * 重复测量或混合设计的测量值与因素标签。
 */
export interface RepeatedDesign {
  /**
   * Within-subject factors in column order, with the last factor varying fastest.
   *
   * 按测量列顺序排列的被试内因素，最后一个因素变化最快。
   */
  within: Factor[]
  /**
   * One aligned participant column per condition.
   *
   * 每个条件一列，按被试对齐。
   */
  samples: number[][]
  /**
   * Group labels keyed by factor name.
   *
   * 以因素名为键的被试分组标签。
   */
  between?: Record<string, Group[]>
}

async function fit({ samples, between = {}, within }: RepeatedDesign, options: FactorialOptions) {
  const model = design(samples, within, between)
  const { groups, factors, cells, n, levene } = model
  const empty = new Map<string, Group>()
  const betweenTerms = await Promise.all(
    terms(groups).map(async (names) => {
      const rows = basis(groups, names, empty)
      return { names, rank: rows.length, ss: await hypothesis(rows, model.counts, checkpoint) }
    }),
  )
  const main = []
  for (const term of terms(within)) {
    const effect = stratum(model, term, empty)
    for (const { names, rank, ss } of betweenTerms) {
      if (term.length + names.length) main.push(effect([...names, ...term], ss, rank))
    }
  }
  const { marginal, compare } = estimates(model)
  const correction = options.correction ?? 'holm'
  const tests = []
  if (options.simple) {
    const { test, by } = options.simple
    axes(model, [...test, ...by])
    if (!test.length) throw new RangeError(tx('请选择检验因素', 'Select a factor to test'))
    const slices = grid(axes(model, by))
    const k = grid(axes(model, test)).length
    if ((slices.length * k * (k - 1)) / 2 > 10000)
      throw new RangeError(tx('两两比较超过 10000 对', 'Over 10,000 pairwise comparisons'))
    for (const levels of slices) {
      const fixed = new Map(by.map((name, i) => [name, levels[i]]))
      const rows = basis(groups, test, fixed)
      const ss = await hypothesis(rows, model.counts, checkpoint)
      const effect = stratum(model, test, fixed)(test, ss, rows.length)
      tests.push({ levels, effect, pairs: compare(test, fixed, correction) })
    }
  }
  const adjusted = adjustPValues(
    tests.map(({ effect }) => effect.corrections[0]?.p ?? effect.p),
    correction,
    'valid',
  )
  const simple = tests.map((v, i) => ({ ...v, adjusted: adjusted[i] }))
  const names = options.marginal ?? factors.map((f) => f.name)
  const means = marginal(names)
  const plot = options.plot
    ? options.plot.length === names.length && options.plot.every((v, i) => v === names[i])
      ? means
      : marginal(options.plot)
    : undefined
  return {
    n,
    factors,
    cells,
    levene,
    main: main.toSorted((a, b) => a.names.length - b.names.length),
    simple,
    marginal: { names, means },
    plot,
  }
}

/**
 * Fit a full factorial model with at least two between-subjects factors.
 *
 * 用至少两个组间因素拟合完整析因模型。
 *
 * @param values - One outcome per participant. The sample size must exceed the number of cells.
 *
 * 每名被试一个因变量值。样本量须大于单元格数。
 *
 * @param between - Map factor names to aligned group labels. All level combinations must occur.
 *
 * 以因素名为键，各列分组标签与因变量按被试对齐。每种水平组合都要有观测值。
 *
 * @param options - Marginal means, simple effects and multiplicity correction (Holm by default).
 *
 * 设置边际均值、简单效应和多重比较校正方法（默认 Holm 法）。
 *
 * @returns `main` lists all Type III tests. Marginal means use equal weights and pointwise 95% confidence intervals.
 *
 * `main` 列出所有 III 型检验。边际均值采用等权平均，并给出逐项 95% 置信区间。
 */
export async function factorialAnova(
  values: number[],
  between: Record<string, Group[]>,
  options: FactorialOptions = {},
) {
  if (Object.keys(between).length < 2)
    throw new RangeError(tx('至少选择两个组间因素', 'Select at least two between-subjects factors'))
  return fit({ samples: [values], within: [], between }, options)
}

/**
 * Fit a repeated-measures or mixed design to complete cases. Simple tests use pooled full-model residuals.
 *
 * 用完整记录拟合重复测量或混合设计。简单效应使用完整模型的合并残差。
 *
 * @param input - One column per condition, with the last factor in `within` varying fastest. Align rows across all columns, including any `between` labels.
 *
 * 每个条件组合一列，`within` 中的最后一个因素变化最快。各列均按被试对齐，包括可选的 `between` 分组标签。
 *
 * @param options - Marginal means, simple effects and multiplicity correction (Holm by default).
 *
 * 设置边际均值、简单效应和多重比较校正方法（默认 Holm 法）。
 *
 * @returns `main` lists main effects followed by interactions of increasing order. `simple` lists the requested simple effects.
 *
 * `main` 先列出主效应，再按阶数从低到高列出交互作用。`simple` 给出指定的简单效应检验。
 */
export async function factorialRepeatedMeasuresAnova(
  input: RepeatedDesign,
  options: FactorialOptions = {},
) {
  if (!input.within.length)
    throw new RangeError(tx('请定义组内因素', 'Define a within-subjects factor'))
  return fit(input, options)
}
