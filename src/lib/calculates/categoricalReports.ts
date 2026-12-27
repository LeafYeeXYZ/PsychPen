import type { DataRow } from '../../types'
import * as pub from '../publication/table'
import { sum } from '../statistics/base'
import { c2p } from '../statistics/distribution/c'
import { fisherExact, ranks, spearman } from '../statistics/nonparam/rank'
import { adjust, correlationCorrections, type Correction } from './adjust'
import { interval, probability, sampleSize, stat, table } from './analysisResult'
import {
  checkPairCount,
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
  uniqueVariables,
} from './groups'
import { reportLabel } from './reportLabel'

type RankOptions = { variables: string[]; correction?: Correction }
export function spearmanReport(rows: DataRow[], options: RankOptions) {
  return spearmanAnalysis(rows, options).report
}
export function spearmanAnalysis(rows: DataRow[], { variables, correction = 'none' }: RankOptions) {
  if (variables.length < 2) throw new Error('请至少选择两个变量')
  uniqueVariables(variables)
  checkPairCount(variables.length)
  const columns = numericColumns(rows, variables).map(ranks)
  const n = columns[0].values.length
  const matrix: pub.Cell[][] = variables.map((_, i) =>
    variables.map((_name, j) => (i === j ? '1' : '')),
  )
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const { rho, p, exact } = spearman(columns[i], columns[j])
      matrix[i][j] = matrix[j][i] = pub.value(rho)
      ps.push(p)
      pairs.push([
        variables[i],
        variables[j],
        pub.value(rho),
        pub.probability(p),
        exact ? '精确置换' : 't 近似',
      ])
    }
  }
  const headers = ['变量 A', '变量 B', 'ρ', '双侧 p', '检验方法']
  if (correction !== 'none') {
    headers.push(correlationCorrections[correction] + ' p')
    adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  }
  const note = '采用平均秩处理并列值。无并列且 n ≤ 9 时枚举秩排列，其余采用双侧 t 近似。'
  const sample = {
    n,
    sample: '所有所选变量均有效的记录。',
    correction: correlationCorrections[correction],
    notes: [note],
  }
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'matrix',
      title: 'Spearman 等级相关矩阵',
      headers: ['ρ', ...variables],
      rows: matrix.map((row, i) => [variables[i], ...row]),
    },
    { ...sample, id: 'pairs', title: 'Spearman 等级相关检验', headers, rows: pairs },
  ]
  const report = [
    '## Spearman 等级相关',
    sampleSize(n, rows.length) + note + (correction === 'none' ? 'p 值未校正。' : ''),
    ...tables.map((t) => pub.tableMarkdown(t)),
  ].join('\n\n')
  return { report, tables }
}

export type FrequencyOptions = {
  variable: string
  kind: 'frequency' | 'uniform' | 'custom'
  expected?: { category: string; weight: number }[]
  count?: string
}
export type CrossOptions = { row: string; column: string; count?: string }

function observations(rows: DataRow[], groups: string[], count?: string) {
  const valid = completeRows(rows, count ? [count] : [], groups)
  const weights = valid.map((row) => (count ? Number(row[count]) : 1))
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0))
    throw new Error('频数列只能包含非负整数')
  const n = sum(weights)
  if (!Number.isSafeInteger(n) || !n) throw new Error('总频数必须是有效的正整数')
  const description =
    sampleSize(valid.length, rows.length) +
    (count ? `按“${reportLabel(count)}”加权，总频数 ${n}。` : '')
  return { valid, weights, n, description }
}

function sparseNote(expected: number[]) {
  const below5 = expected.filter((n) => n < 5).length
  if (!below5) return ''
  return `> 有 ${below5} 个单元格的期望频数小于 5，最小期望频数为 ${stat(Math.min(...expected))}。请谨慎解释渐近 p 值。`
}
const percent = (fraction: number) => (fraction * 100).toFixed(2) + '%'

export function frequencyReport(
  rows: DataRow[],
  { variable, kind, expected = [], count }: FrequencyOptions,
) {
  const { valid, weights, n, description } = observations(rows, [variable], count)
  const counts = new Map<string, number>()
  valid.forEach((row, i) => {
    const key = String(row[variable])
    counts.set(key, (counts.get(key) ?? 0) + weights[i])
  })
  const custom = kind === 'custom'
  const proportions = new Map<string, number>()
  if (custom) {
    for (const item of expected) {
      if (
        !item?.category ||
        !Number.isFinite(item.weight) ||
        item.weight <= 0 ||
        proportions.has(item.category)
      )
        throw new Error('请为每个类别指定唯一名称和正的期望权重')
      proportions.set(item.category, item.weight)
      if (!counts.has(item.category)) counts.set(item.category, 0)
    }
    if (counts.size !== proportions.size) throw new Error('请为所有观测类别填写期望权重')
  }
  if (counts.size > 10000) throw new Error('类别数超过 10000，请检查分类变量')
  const labels = sortGroupLabels(
    counts.keys(),
    valid.every((r) => typeof r[variable] === 'number') &&
      [...counts.keys()].every((key) => Number.isFinite(Number(key))),
  )
  const observed = labels.map((key) => counts.get(key) ?? 0)
  const goodness = kind !== 'frequency'
  const parts = [
    `## ${reportLabel(variable)} · ${goodness ? 'χ² 拟合优度检验' : '频数分布'}`,
    description,
  ]
  if (!goodness) {
    parts.push(
      table(
        ['类别', '频数', '百分比'],
        labels.map((v, i) => [reportLabel(v), observed[i], percent(observed[i] / n)]),
      ),
    )
    return parts.join('\n\n')
  }
  if (labels.length < 2) throw new Error('拟合优度检验至少需要两个类别')
  const total = custom ? sum(Array.from(proportions.values())) : labels.length
  const target = labels.map((key) => n * ((proportions.get(key) ?? 1) / total))
  if (target.some((v) => !(v > 0))) throw new Error('请检查期望权重的量纲')
  const residuals = target.map((e, i) => (observed[i] - e) / Math.sqrt(e))
  const chi = sum(residuals.map((r) => r ** 2)),
    df = labels.length - 1
  parts.push(
    custom ? '根据预设权重换算各类别期望比例。' : '原假设为各类别等概率。',
    table(
      ['类别', '频数', '百分比', '期望比例', '期望频数', 'Pearson 残差'],
      labels.map((v, i) => [
        reportLabel(v),
        observed[i],
        percent(observed[i] / n),
        percent(target[i] / n),
        stat(target[i]),
        stat(residuals[i]),
      ]),
    ),
    `χ²(${df}) = ${stat(chi)}，p = ${probability(c2p(chi, df))}，Cohen’s w = ${stat(Math.sqrt(chi / n))}。`,
    sparseNote(target),
  )
  return parts.filter(Boolean).join('\n\n')
}

export function crossReport(rows: DataRow[], { row, column, count }: CrossOptions) {
  const { valid, weights, n, description } = observations(rows, [row, column], count)
  const a = encodeGroups(valid, row),
    b = encodeGroups(valid, column)
  const r = a.labels.length,
    c = b.labels.length
  if (r * c > 10000) throw new Error('交叉表超过 10000 个单元格，请检查分类变量')
  const observed = a.labels.map(() => b.labels.map(() => 0))
  weights.forEach((w, i) => {
    observed[a.codes[i]][b.codes[i]] += w
  })
  const byRow = observed.map(sum),
    byColumn = b.labels.map((_, j) => sum(observed.map((v) => v[j])))
  if ([...byRow, ...byColumn].includes(0))
    throw new Error('存在总频数为零的整行或整列，请删除相应的空类别')
  const expected = byRow.map((x) => byColumn.map((y) => (x * y) / n))
  const chi = sum(expected.map((v, i) => sum(v.map((e, j) => (observed[i][j] - e) ** 2 / e))))
  const df = (r - 1) * (c - 1)
  const parts = [
    '## 交叉表与 χ² 独立性检验',
    description + '每格依次列出观测频数、行百分比、列百分比和期望频数。',
    table(
      [reportLabel(row) + ' × ' + reportLabel(column), ...b.labels.map(reportLabel), '合计'],
      [
        ...observed.map((line, i) => [
          reportLabel(a.labels[i]),
          ...line.map(
            (v, j) =>
              `${v}<br>${percent(v / byRow[i])} / ${percent(v / byColumn[j])}<br>期望 ${stat(expected[i][j])}`,
          ),
          byRow[i],
        ]),
        ['合计', ...byColumn, n],
      ],
    ),
    `Pearson χ²(${df}) = ${stat(chi)}，p = ${probability(c2p(chi, df))}（未做连续性校正）。Cramér’s V = ${stat(Math.sqrt(chi / (n * Math.min(r - 1, c - 1))))}。`,
    sparseNote(expected.flat()),
  ]
  if (r === 2 && c === 2) {
    const [[x, y], [z, t]] = observed
    if (Math.min(x, y, z, t) > 0) {
      const log = Math.log((x * t) / (y * z)),
        d = 1.95996398454 * Math.sqrt(1 / x + 1 / y + 1 / z + 1 / t)
      parts.push(
        `第一行相对第二行，第一列相对第二列的优势比 OR = ${stat(Math.exp(log))}，Wald 95% CI ${interval(Math.exp(log - d), Math.exp(log + d))}。`,
      )
    } else parts.push('存在零频数格，不报告常规对数优势比及 Wald 区间。')
    const phi = (x * t - y * z) / Math.sqrt(byRow[0] * byRow[1] * byColumn[0] * byColumn[1])
    parts.push(
      `按表中顺序编码，φ = ${stat(phi)}。双侧 Fisher 精确检验 p = ${probability(fisherExact(observed))}。`,
    )
  }
  return parts.filter(Boolean).join('\n\n')
}
