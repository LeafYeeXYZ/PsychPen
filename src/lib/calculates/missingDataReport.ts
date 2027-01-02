import { missingData, type MissingDataResult } from 'psychpen/missingData'

import { tx } from '../locale'
import { probability, tableMarkdown, value, type ResultTable } from '../publication/table'
import { formatStatistic } from '../utils'
import type { ReportChart } from './analysisResult'
import { detailCsv } from './detailCsv'
import { rowNumberLabel } from './sourceRows'

interface Input {
  variables: string[]
  matrix: (number | string | undefined)[][]
  indices?: number[]
  mcar: boolean
}

const maxCases = 20
const maxPatterns = 30

function missingChart(names: string[], { patterns, variables }: MissingDataResult): ReportChart {
  // Keep the same variable and pattern numbers in the table and in a compact figure.
  const order = variables.map((_, i) => i)
  const notes = [tx('缺失率按全部记录计算。', 'Percentages use all cases.')]
  if (order.length > 24) {
    order.sort((a, b) => variables[b].missing - variables[a].missing)
    order.length = 24
    notes.push(
      tx(
        '图中列出缺失率最高的 24 个变量。',
        'The figure shows the 24 variables with the most missing values.',
      ),
    )
  }
  const shown = patterns.slice(0, 12)
  if (patterns.length > shown.length)
    notes.push(
      tx('图中列出最常见的 12 种模式。', 'The figure shows the 12 most frequent patterns.'),
    )
  return {
    title: tx('缺失分布', 'Missingness map'),
    x: tx('模式', 'Pattern'),
    y: tx('缺失率 (%)', 'Missing (%)'),
    categories: order.map((i) => i + 1 + '. ' + names[i]),
    series: shown.map(({ missing }, i) => {
      const columns = new Set(missing)
      return { name: String(i + 1), data: order.map((j) => Number(columns.has(j))) }
    }),
    missingMap: {
      counts: shown.map(({ count }) => count),
      rates: order.map((i) => variables[i].rate),
      missing: tx('缺失', 'Missing'),
      observed: tx('有效', 'Observed'),
      note: notes.join(' '),
    },
  }
}

export function buildMissingReport({ matrix, variables: names, indices, mcar }: Input) {
  const result = missingData(matrix, { mcar })
  const { cases, patterns, variables, reason, mcar: test } = result
  const n = cases.length
  const k = names.length
  const complete = patterns.find((p) => !p.missing.length)?.count ?? 0
  const sample = tx(
    '完整记录 {0} 条，含缺失值的记录 {4} 条。{1} 个变量共缺失 {2} 个值，缺失率为 {3}%。',
    '{0} cases were complete and {4} had missing values. Across {1} variables, {2} values were missing ({3}%).',
    complete,
    k,
    result.missing,
    formatStatistic(result.rate * 100),
    n - complete,
  )
  const parts = [
    tx('## 缺失数据分析', '## Missing data analysis'),
    tx('<i>N</i> = {0}。{1}', '<i>N</i> = {0}. {1}', n, sample),
  ]
  const tables: ResultTable[] = []
  function add(table: ResultTable) {
    tables.push(table)
    parts.push('### ' + table.title, tableMarkdown(table))
  }

  if (test) {
    const empty = patterns.find((p) => p.missing.length === k)?.count ?? 0
    add({
      id: 'mcar',
      title: tx('Little 完全随机缺失检验', 'Little’s MCAR test'),
      sample: empty
        ? tx(
            '检验排除 {0} 条所选变量全部缺失的记录。',
            'The test excludes {0} cases missing every selected variable.',
            empty,
          )
        : sample,
      n: n - empty,
      headers: ['n', 'χ²', 'df', 'p'],
      rows: [[n - empty, value(test.statistic), test.df, probability(test.p)]],
    })
    if (empty) parts.push(tables[0].sample)
    parts.push(
      test.p < 0.05
        ? tx(
            '在 .05 水平上拒绝完全随机缺失假设。',
            'The test rejects the MCAR hypothesis at the .05 level.',
          )
        : tx(
            '在 .05 水平上未拒绝完全随机缺失假设，仍可能存在其他缺失机制。',
            'The test does not reject MCAR at the .05 level. Other missingness mechanisms remain possible.',
          ),
    )
  } else if (mcar && reason) {
    parts.push(tx('Little 检验未执行。{0}', 'Little’s test was unavailable. {0}', reason))
  }

  const countLabel = tx('缺失数', 'Missing')
  const rateLabel = tx('缺失率 (%)', 'Missing (%)')
  const patternLabel = tx('模式', 'Pattern')
  const itemsLabel = tx('缺失变量', 'Missing variables')
  const rowLabel = rowNumberLabel(indices)
  const patternNames = patterns.map(({ missing }) =>
    missing.map((i) => names[i]).join(tx('、', ', ')),
  )
  add({
    id: 'missingVariables',
    title: tx('各变量缺失率', 'Missingness by variable'),
    n,
    sample,
    headers: [
      tx('序号', 'No.'),
      tx('变量', 'Variable'),
      tx('有效数', 'Observed'),
      countLabel,
      rateLabel,
    ],
    rows: variables.map(({ missing, rate }, i) => [
      i + 1,
      names[i],
      n - missing,
      missing,
      value(rate * 100),
    ]),
  })
  add({
    id: 'missingPatterns',
    title: tx('缺失模式', 'Missing data patterns'),
    n,
    sample,
    headers: [patternLabel, itemsLabel, 'n', tx('占比 (%)', 'Cases (%)')],
    rows: patterns
      .slice(0, maxPatterns)
      .map(({ count, rate }, i) => [
        i + 1,
        patternNames[i] || tx('无缺失', 'Complete'),
        count,
        value(rate * 100),
      ]),
  })
  if (patterns.length > maxPatterns)
    parts.push(
      tx(
        '共 {0} 种模式，表中列出最常见的 {1} 种。',
        'The table shows the {1} most frequent patterns out of {0}.',
        patterns.length,
        maxPatterns,
      ),
    )
  const headers = [rowLabel, patternLabel, countLabel, rateLabel]
  if (n > complete) {
    const incomplete = cases.flatMap((item, i) => (item.missing ? [i] : []))
    if (incomplete.length > maxCases) incomplete.sort((a, b) => cases[b].missing - cases[a].missing)
    add({
      id: 'missingCases',
      title: tx('被试缺失率', 'Missingness by case'),
      n,
      sample,
      headers,
      rows: incomplete
        .slice(0, maxCases)
        .map((i) => [
          indices?.[i] ?? i + 1,
          cases[i].pattern + 1,
          cases[i].missing,
          value(cases[i].rate * 100),
        ]),
    })
    parts.push(
      incomplete.length > maxCases
        ? tx(
            '表中列出缺失率最高的 {0} 条记录，可下载全部记录的缺失明细。',
            'The table shows the {0} cases with the most missing values. The download includes all cases.',
            maxCases,
          )
        : tx(
            '表中仅列出含缺失值的记录，可下载全部记录的缺失明细。',
            'Only incomplete cases are shown. The download includes all cases.',
          ),
    )
  }
  function* details() {
    for (const [i, { pattern, missing, rate }] of cases.entries())
      yield [
        indices?.[i] ?? i + 1,
        pattern + 1,
        missing,
        rate * 100,
        patternNames[pattern],
        patterns[pattern].count,
      ]
  }
  return {
    report: parts.join('\n\n'),
    tables,
    chart: missingChart(names, result),
    attachment: detailCsv([...headers, itemsLabel, tx('模式频数', 'Pattern count')], details()),
  }
}
