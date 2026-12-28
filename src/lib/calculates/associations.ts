import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sp } from '../statistics/base'
import { unitResidual } from '../statistics/correlation/partial'
import { PearsonCorrTest } from '../statistics/correlation/pearson'
import { t2p, z2p } from '../statistics/distribution'
import { mcnemar } from '../statistics/nonparam/mcnemar'
import { shapiroWilk } from '../statistics/nonparam/shapiro'
import type { Correction } from './adjust'
import { adjust, correlationCorrections } from './adjust'
import { stat, probability, table, sampleSize } from './analysisResult'
import {
  calculationBreaks,
  splitGroups,
  checkPairCount,
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
} from './groups'
import { reportLabel } from './reportLabel'

type PartialOptions = { variables: string[]; controls: string[]; correction?: Correction }

export async function partialAnalysis(
  rows: DataRow[],
  { variables, controls, correction = 'holm' }: PartialOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (variables.length < 2 || !controls.length)
    throw new Error(
      tx('请至少选择两个相关变量和一个控制变量', 'Select at least two variables and one control.'),
    )
  checkPairCount(variables.length)
  const all = [...controls, ...variables]
  const valid = completeRows(rows, all)
  const df = valid.length - controls.length - 2
  if (df < 1)
    throw new Error(
      tx(
        '有效样本数须大于控制变量数加 2',
        'The sample size must exceed the number of controls plus two.',
      ),
    )
  const basis: Float64Array[] = []
  const residuals: Float64Array[] = []
  const matrix = variables.map(() => variables.map(() => 1))
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  const width = df > 1 ? 1.959963984540054 / Math.sqrt(df - 1) : NaN
  const pause = calculationBreaks(signal)
  for (const name of all) {
    const control = basis.length < controls.length
    const x = new Float64Array(valid.length)
    for (let i = 0; i < valid.length; i++) x[i] = Number(valid[i][name])
    unitResidual(x, basis, control)
    if (control) basis.push(x)
    else residuals.push(x)
    await pause()
  }
  for (let i = 0; i < variables.length - 1; i++) {
    for (let j = i + 1; j < variables.length; j++) {
      const r = Math.min(1, Math.max(-1, sp(residuals[i], residuals[j], [0, 0])))
      matrix[i][j] = matrix[j][i] = r
      const z = Math.atanh(r)
      const p = t2p(r * Math.sqrt(df / (1 - r * r)), df)
      ps.push(p)
      pairs.push([
        variables[i],
        variables[j],
        pub.value(r),
        pub.bounds(Math.tanh(z - width), Math.tanh(z + width)),
        pub.probability(p),
      ])
    }
    await pause()
  }
  adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  const sample = {
    n: valid.length,
    sample: tx(
      '排除所选列缺失的记录。共同控制 {0}，df = {1}。',
      'Complete cases. Controlling for {0}, df = {1}.',
      controls.join(tx('、', ', ')),
      df,
    ),
    correction: correlationCorrections()[correction],
  }
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'matrix',
      title: tx('Pearson 偏相关矩阵', 'Pearson partial correlation matrix'),
      headers: [tx('偏相关', 'Partial correlation'), ...variables],
      rows: matrix.map((row, i) => [variables[i], ...row.map((x) => pub.value(x))]),
    },
    {
      ...sample,
      id: 'pairs',
      title: tx('偏相关检验', 'Partial correlation tests'),
      headers: [
        tx('变量 A', 'Variable A'),
        tx('变量 B', 'Variable B'),
        tx('偏相关', 'Partial correlation'),
        '95% CI',
        tx('双侧 p', 'Two-tailed p'),
        tx('调整后 p', 'Adjusted p'),
      ],
      confidence: 95,
      rows: pairs,
      notes: [
        tx(
          '95% 区间为逐对 Fisher z 近似，df ≤ 1 时不报告。',
          'Pairwise 95% CIs use Fisher’s z approximation when df > 1.',
        ),
      ],
    },
  ]
  const report = [
    tx('## Pearson 偏相关矩阵', '## Pearson partial correlation matrix'),
    sampleSize(valid.length, rows.length) +
      tx(
        '共同控制 {0}。df = {1}，采用 {2}。95% 区间为逐对 Fisher z 近似，df ≤ 1 时不报告。',
        'Controlling for {0}. df = {1}. Adjustment: {2}. Pairwise 95% CIs use Fisher’s z approximation when df > 1.',
        controls.map(reportLabel).join(tx('、', ', ')),
        df,
        correlationCorrections()[correction],
      ),
    ...tables.map((t) => pub.tableMarkdown(t)),
  ].join('\n\n')
  return { report, tables }
}

export function compareCorrelations(
  rows: DataRow[],
  { x, y, group }: { x: string; y: string; group: string },
) {
  const valid = completeRows(rows, [x, y], [group])
  const { codes, labels } = encodeGroups(valid, group, 2)
  const result = labels.map((_, i) => {
    const [a, b] = numericColumns(
      valid.filter((_row, j) => codes[j] === i),
      [x, y],
    )
    if (a.length < 4)
      throw new Error(
        tx('每个独立组至少需要四对数据', 'Each independent group needs at least four pairs.'),
      )
    const { r } = new PearsonCorrTest(a, b, 0.05)
    if (!(Math.abs(r) < 1))
      throw new Error(
        tx('完全相关时无法作 Fisher z 比较', 'Fisher’s z is undefined for perfect correlations.'),
      )
    return { n: a.length, r, z: Math.atanh(r) }
  })
  const [a, b] = result
  const z = (a.z - b.z) / Math.sqrt(1 / (a.n - 3) + 1 / (b.n - 3))
  return [
    tx('## 两独立组的相关系数比较', '## Comparing correlations in independent groups'),
    tx(
      '比较 {0} 与 {1} 的 Pearson 相关。按第一组减第二组进行 Fisher z 检验。',
      'Pearson correlation between {0} and {1}. Fisher’s z compares the first group minus the second.',
      reportLabel(x),
      reportLabel(y),
    ),
    table(
      [tx('组别', 'Group'), 'n', 'r', 'Fisher z'],
      result.map(({ n, r, z: transform }, i) => [
        reportLabel(labels[i]),
        n,
        stat(r),
        stat(transform),
      ]),
    ),
    tx(
      'Δr = {0}，z = {1}，双侧 p = {2}。',
      'Δr = {0}, z = {1}, two-tailed p = {2}.',
      stat(a.r - b.r),
      stat(z),
      probability(2 * z2p(-Math.abs(z))),
    ),
  ].join('\n\n')
}

export async function shapiroReport(
  rows: DataRow[],
  { variables, group }: { variables: string[]; group?: string },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (!variables.length || (group && variables.length !== 1))
    throw new Error(
      tx('按组时请选择一个数值变量', 'For grouped data, select one numeric variable.'),
    )
  const groups = group ? splitGroups(rows, variables[0], group) : undefined
  const names = (groups?.groups ?? variables).map(reportLabel)
  const test = shapiroWilk()
  const pause = calculationBreaks(signal)
  const results = []
  for (const [i, name] of names.entries()) {
    const sample = groups ? groups.data[i] : numericColumns(rows, [variables[i]])[0]
    const { w, p } = test(sample)
    results.push([name, sample.length, stat(w), probability(p)])
    await pause()
  }
  signal.throwIfAborted()
  return [
    tx('## Shapiro–Wilk 正态性检验', '## Shapiro–Wilk normality test'),
    group
      ? tx(
          '按 {0} 比较 {1}。',
          'Compare {1} across levels of {0}.',
          reportLabel(group),
          reportLabel(variables[0]),
        )
      : tx('按列分别去除缺失记录。', 'Missing values are excluded separately for each column.'),
    table([group ? tx('组别', 'Group') : tx('变量', 'Variable'), 'n', 'W', 'p'], results),
  ].join('\n\n')
}

export function pairedCategories(rows: DataRow[], variables: string[], max: number) {
  if (variables.length !== 2)
    throw new Error(tx('请选择两列配对分类数据', 'Choose two paired categorical columns.'))
  const valid = completeRows(rows, [], variables)
  const [a, b] = variables
  const values = new Set<string>()
  let numeric = true
  for (const row of valid) {
    if (typeof row[a] !== 'number' || typeof row[b] !== 'number') numeric = false
    values.add(String(row[a])).add(String(row[b]))
    if (values.size > max) break
  }
  const labels = sortGroupLabels(values, numeric)
  if (labels.length < 2 || labels.length > max)
    throw new Error(
      tx(
        '两列合并后须有 {0}不同类别，编码须一致',
        'Use the same coding in both columns, with {0} distinct categories in total.',
        max === 2 ? tx('两个', 'two') : tx('2 至 {0} 个', '2 to {0}', max),
      ),
    )
  const index = new Map(labels.map((s, i) => [s, i]))
  const counts = labels.map(() => labels.map(() => 0))
  for (const r of valid) counts[index.get(String(r[a])) ?? 0][index.get(String(r[b])) ?? 0]++
  const names = labels.map(reportLabel)
  return {
    counts,
    n: valid.length,
    numeric,
    summary: table(
      [variables.map(reportLabel).join(' × '), ...names],
      counts.map((row, i) => [names[i], ...row]),
    ),
  }
}
export function mcnemarReport(
  rows: DataRow[],
  { variables }: { variables: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { counts, n, summary } = pairedCategories(rows, variables, 2)
  const b = counts[0][1],
    c = counts[1][0]
  const test = mcnemar(b, c)
  return [
    tx('## McNemar 配对检验', '## McNemar’s test for paired data'),
    tx(
      '{0}行与列使用相同的类别顺序。',
      '{0}Rows and columns use the same category order.',
      sampleSize(n, rows.length),
    ),
    summary,
    test
      ? tx(
          '不一致对共 {0} 对。连续性校正 χ²(1) = {1}，p = {2}。双侧精确二项检验 p = {3}。',
          'Discordant pairs: {0}. Continuity-corrected χ²(1) = {1}, p = {2}. Two-sided exact binomial p = {3}.',
          b + c,
          stat(test.chi),
          probability(test.p),
          probability(test.exact),
        )
      : tx('没有不一致对，无法估计差异检验。', 'No discordant pairs to test.'),
  ].join('\n\n')
}
