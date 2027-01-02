import { mcnemar } from 'psychpen/categorical'
import { compareDependentCorrelations, compareCorrelations as compare } from 'psychpen/correlation'
import { createShapiroWilk } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { inlineP } from '../utils'
import { comparisonColumns, type ComparisonOptions } from './analysisOptions'
import { stat, sampleSize } from './analysisResult'
import {
  calculationBreaks,
  splitGroups,
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
} from './groups'
import { reportLabel } from './reportLabel'

export { partialAnalysis } from './runCorrelation'

export function correlationComparison(rows: DataRow[], options: ComparisonOptions) {
  const { numeric, groups } = comparisonColumns(options)
  if (groups.length)
    return compareCorrelations(rows, { x: options.x, y: options.y, group: groups[0] })
  const valid = completeRows(rows, numeric)
  const result = compareDependentCorrelations(
    numeric.map((name) => valid.map((row) => Number(row[name]))),
  )
  const [x, y, z, w] = numeric
  const shared = result.method === 'williams'
  const sample = sampleSize(result.n, rows.length).trimEnd()
  const coefficients: pub.ResultTable = {
    id: 'pairs',
    title: tx('Pearson 相关系数', 'Pearson correlations'),
    sample,
    n: result.n,
    headers: [tx('变量 A', 'Variable A'), tx('变量 B', 'Variable B'), 'r'],
    rows: [
      [x, y, pub.bounded(result.first)],
      [shared ? x : z, shared ? z : w, pub.bounded(result.second)],
    ],
  }
  const test: pub.ResultTable = {
    id: 'difference',
    title: tx('相关系数差异检验', 'Comparison of correlations'),
    sample,
    n: result.n,
    headers: [
      'Δr',
      ...(shared ? ['Williams t', 'df'] : ['Dunn–Clark z']),
      tx('双侧 p', 'Two-tailed p'),
    ],
    rows: [
      [
        pub.value(result.difference),
        ...(shared ? [pub.value(result.t), result.df] : [pub.value(result.z)]),
        pub.probability(result.p),
      ],
    ],
  }
  const report = [
    tx('## 同一样本的 Pearson 相关系数比较', '## Comparing Pearson correlations in one sample'),
    sample +
      (shared
        ? tx('两对变量共用 {0}。', ' Both correlations share {0}.', reportLabel(x))
        : tx(
            '两对变量不重叠，采用 Dunn–Clark 大样本近似。',
            ' The pairs have no shared variable. Dunn–Clark uses a large-sample approximation.',
          )),
    pub.tableMarkdown(coefficients),
    tx('Δr 为第一对减第二对。', 'Δr is the first correlation minus the second.'),
    pub.tableMarkdown(test),
  ].join('\n\n')
  return { report, tables: [coefficients, test] }
}

export function compareCorrelations(
  rows: DataRow[],
  { x, y, group }: { x: string; y: string; group: string },
) {
  const valid = completeRows(rows, [x, y], [group])
  const { codes, labels } = encodeGroups(valid, group, 2)
  function groupData(i: number): [number[], number[]] {
    const [a, b] = numericColumns(
      valid.filter((_row, j) => codes[j] === i),
      [x, y],
    )
    return [a, b]
  }
  const { groups: result, z, p, difference } = compare(groupData(0), groupData(1))
  const sample =
    sampleSize(valid.length, rows.length) +
    tx(
      '按 {2} 分组比较 {0} 与 {1} 的 Pearson 相关。Fisher z 检验按第一组减第二组计算。',
      'Pearson correlations between {0} and {1} by {2}. Fisher’s z compares the first group minus the second.',
      reportLabel(x),
      reportLabel(y),
      reportLabel(group),
    )
  const correlations: pub.ResultTable = {
    id: 'correlations',
    title: tx('两独立组的相关系数比较', 'Comparing correlations in independent groups'),
    sample,
    headers: [tx('组别', 'Group'), 'n', 'r', 'Fisher z'],
    rows: result.map(({ n, r, z: transform }, i) => [
      labels[i],
      n,
      pub.bounded(r),
      pub.value(transform),
    ]),
  }
  const report = [
    '## ' + correlations.title,
    sample,
    pub.tableMarkdown(correlations),
    tx(
      'Δ<i>r</i> = {0}，<i>z</i> = {1}，双侧 {2}。',
      'Δ<i>r</i> = {0}, <i>z</i> = {1}, two-tailed {2}.',
      stat(difference),
      stat(z),
      inlineP(p),
    ),
  ].join('\n\n')
  return { report, tables: [correlations] }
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
  const names = groups?.groups ?? variables
  const test = createShapiroWilk()
  const pause = calculationBreaks(signal)
  const results = []
  for (const [i, name] of names.entries()) {
    const sample = groups ? groups.data[i] : numericColumns(rows, [variables[i]])[0]
    const { w, p } = test(sample)
    results.push([name, sample.length, pub.bounded(w), pub.probability(p)])
    await pause()
  }
  signal.throwIfAborted()
  const result: pub.ResultTable = {
    id: 'shapiro',
    title: tx('Shapiro–Wilk 正态性检验', 'Shapiro–Wilk normality test'),
    sample: group
      ? tx(
          '去除缺失记录后，按 {0} 分组检验 {1} 的正态性。',
          'Normality of {1} within each level of {0}, excluding incomplete cases.',
          reportLabel(group),
          reportLabel(variables[0]),
        )
      : tx('按列分别去除缺失记录。', 'Missing values are excluded separately for each column.'),
    headers: [group ? tx('组别', 'Group') : tx('变量', 'Variable'), 'n', 'W', 'p'],
    rows: results,
  }
  return {
    report: ['## ' + result.title, result.sample, pub.tableMarkdown(result)].join('\n\n'),
    tables: [result],
  }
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
  const contingency: pub.ResultTable = {
    id: 'contingency',
    title: tx('列联表', 'Contingency table'),
    sample: sampleSize(valid.length, rows.length).trimEnd(),
    headers: [variables.join(' × '), ...labels],
    rows: counts.map((row, i) => [labels[i], ...row]),
  }
  return { counts, n: valid.length, numeric, contingency }
}

export function mcnemarReport(
  rows: DataRow[],
  { variables }: { variables: string[] },
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { counts, n, contingency } = pairedCategories(rows, variables, 2)
  const b = counts[0][1],
    c = counts[1][0]
  const test = mcnemar(b, c)
  const report = [
    tx('## McNemar 配对检验', '## McNemar’s test for paired data'),
    tx(
      '{0}行与列使用相同的类别顺序。',
      '{0}Rows and columns use the same category order.',
      sampleSize(n, rows.length),
    ),
    pub.tableMarkdown(contingency),
    test
      ? tx(
          '不一致对共 {0} 对。连续性校正 χ²(1) = {1}，{2}。双侧精确二项检验 {3}。',
          'Discordant pairs: {0}. Continuity-corrected χ²(1) = {1}, {2}. Two-sided exact binomial test {3}.',
          b + c,
          stat(test.chi),
          inlineP(test.p),
          inlineP(test.exact),
        )
      : tx('没有不一致对，无法估计差异检验。', 'No discordant pairs to test.'),
  ].join('\n\n')
  return { report, tables: [contingency] }
}
