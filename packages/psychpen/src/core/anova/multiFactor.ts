import { adjustPValues, type Correction } from '../../distributions.ts'
import { tx } from '../../locale.ts'
import { checkpoint, type Group } from '../../validation.ts'
import { basis, hypothesis } from './contrasts.ts'
import { design, grid, terms, type Factor } from './design.ts'
import { axes, estimates } from './marginalMeans.ts'
import { stratum } from './multiRepeated.ts'

export interface FactorialOptions {
  /** Factors retained in the marginal means. 计算边际均值时保留的因素。 */
  marginal?: string[]
  /** Test a term at each combination of the conditioning factors. 在固定因素的各水平组合下检验指定效应。 */
  simple?: { test: string[]; by: string[] }
  /** Adjust simple tests together and pairs within each slice. 对简单效应整体校正，各固定组合内分别校正两两比较。 */
  correction?: Correction
  /** Additional dimensions for plotted marginal means. 绘图所需的边际均值维度。 */
  plot?: string[]
}
export interface RepeatedDesign {
  /** Ordered factors and levels. 按测量顺序排列的因素和水平。 */
  within: Factor[]
  /** One aligned participant column per condition. 每个条件一列，按被试对齐。 */
  samples: number[][]
  /** Group labels keyed by factor name. 以因素名为键的被试分组标签。 */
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
 * Fit the full between-subjects factorial model with Type III tests and equal marginal weights.
 * Supply one outcome and one label per factor for each participant. Intervals are pointwise 95% CIs.
 * 用 III 型平方和及等权边际均值检验完整组间析因模型。每名被试提供一个结果和各因素的标签。区间为逐项 95% 置信区间。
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
 * Fit a repeated or mixed design to complete participants. Supply one column per combination,
 * varying the last within-subject factor fastest. Simple tests use pooled full-model residuals.
 * 对完整被试拟合重复测量或混合设计。每个组内组合一列，最后一个组内因素变化最快。简单效应使用完整模型的合并残差。
 */
export async function factorialRepeatedMeasuresAnova(
  input: RepeatedDesign,
  options: FactorialOptions = {},
) {
  if (!input.within.length)
    throw new RangeError(tx('请定义组内因素', 'Define a within-subjects factor'))
  return fit(input, options)
}
