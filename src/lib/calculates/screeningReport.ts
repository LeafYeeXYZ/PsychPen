import { screenResponses, type ScreeningOptions, type ScreeningRow } from 'psychpen/screening'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import { formatted, tableMarkdown, value, type ResultTable } from '../publication/table'
import { formatStatistic } from '../utils'
import { detailCsv } from './detailCsv'
import { uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'
import { rowNumberLabel } from './sourceRows'

export type ScreeningForm = Omit<ScreeningOptions, 'attention' | 'duration' | 'missingRate'> & {
  variables: string[]
  missingPercent?: number
  attention?: { variable: string; expected: string }[]
  duration?: string
}

export function screeningInput(rows: DataRow[], settings: ScreeningForm, indices?: number[]) {
  const { variables, attention = [], duration, missingPercent = 100, ...thresholds } = settings
  const time = duration ? [duration] : []
  uniqueVariables([...variables, ...time])
  uniqueVariables([...attention.map((check) => check.variable), ...time])
  const numeric = (name: string) =>
    rows.map((row) => {
      const v = Object.hasOwn(row, name) ? row[name] : undefined
      return v === undefined ? undefined : numericValue(v)
    })
  return {
    indices,
    settings,
    items: variables.map(numeric),
    options: {
      ...thresholds,
      missingRate: missingPercent / 100,
      duration: duration ? numeric(duration) : undefined,
      attention: attention.map(({ variable, expected }) => ({
        expected,
        responses: rows.map((row) => (Object.hasOwn(row, variable) ? row[variable] : undefined)),
      })),
    },
  }
}

type Flag = ScreeningRow['flags'][number]

function score(x: number | undefined, threshold?: number) {
  if (x === undefined || threshold === undefined) return value(x)
  return formatted(x, formatStatistic(x, 2, false, [threshold]))
}

export function buildScreeningReport({
  items,
  options,
  settings,
  indices,
}: ReturnType<typeof screeningInput>) {
  const { rows, flagged } = screenResponses(items, options)
  const {
    variables,
    attention = [],
    duration,
    minTime = 0,
    maxTime,
    minRun = items.length,
    maxSD,
    missingPercent = 100,
    duplicates = true,
  } = settings
  const sample = tx(
    '纳入筛选后的全部记录。已插值的题目按插值结果核查。',
    'All records after filtering, including any imputed values.',
  )
  const labels = {
    run: tx('连续同答', 'Long run'),
    sd: tx('低标准差', 'Low SD'),
    missing: tx('缺失率', 'Missingness'),
    duration: tx('时长异常', 'Response time'),
    attention: tx('注意力检测未通过', 'Failed attention check'),
    duplicate: tx('疑似重复', 'Possible duplicate'),
  }
  const counts: Record<Flag, number> = {
    run: 0,
    sd: 0,
    missing: 0,
    duration: 0,
    attention: 0,
    duplicate: 0,
  }
  for (const row of rows) for (const flag of row.flags) counts[flag]++
  const rules: [Flag, string][] = [['run', tx('≥ {0} 题', '≥ {0} items', minRun)]]
  if (maxSD !== undefined) rules.push(['sd', 'SD ≤ ' + maxSD])
  rules.push(['missing', '≥ ' + missingPercent + '%'])
  if (attention.length)
    rules.push(['attention', tx('任一题答错或漏答', 'Any wrong or missing answer')])
  if (duration)
    rules.push([
      'duration',
      tx(
        '{0} 缺失或超出 [{1}, {2}]',
        '{0} missing or outside [{1}, {2}]',
        duration,
        minTime,
        maxTime ?? '∞',
      ),
    ])
  if (duplicates)
    rules.push(['duplicate', tx('所有题目作答完整且逐题相同', 'Identical complete responses')])
  const summary: ResultTable = {
    id: 'screening',
    title: tx('各项标记', 'Flags by criterion'),
    sample,
    n: rows.length,
    headers: [
      tx('标记', 'Flag'),
      tx('条件', 'Criterion'),
      tx('记录数', 'Rows'),
      tx('占比（%）', 'Percent'),
    ],
    rows: rules.map(([flag, criterion]) => [
      labels[flag],
      criterion,
      counts[flag],
      value((100 * counts[flag]) / rows.length),
    ]),
  }
  const rowLabel = rowNumberLabel(indices)
  const headers = [
    rowLabel,
    tx('最长连续同答', 'Longest run'),
    tx('个体内标准差', 'Within-person SD'),
    tx('缺失率（%）', 'Missing (%)'),
  ]
  if (duration) headers.push(tx('作答时长', 'Time'))
  if (attention.length) headers.push(tx('未通过题目', 'Failed items'))
  if (duplicates) headers.push(tx('重复组首行', 'First match'))
  headers.push(tx('标记', 'Flags'))
  function fields(row: ScreeningRow, i: number) {
    const cells: (number | string | undefined)[] = []
    if (duration) cells.push(options.duration?.[i])
    if (attention.length)
      cells.push(row.failedChecks.map((j) => attention[j - 1].variable).join(tx('、', ', ')))
    const first = row.duplicateGroup
    if (duplicates) cells.push(first && (indices?.[first - 1] ?? first))
    cells.push(row.flags.map((f) => labels[f]).join(tx('、', ', ')))
    return cells
  }
  function* records() {
    for (const [i, row] of rows.entries()) {
      yield [
        indices?.[i] ?? i + 1,
        row.longestRun,
        row.sd,
        100 * row.missingRate,
        ...fields(row, i),
      ]
    }
  }
  const detail: ResultTable = {
    id: 'screening-rows',
    title: tx('标记记录', 'Flagged responses'),
    n: rows.length,
    sample,
    headers,
    rows: [],
  }
  for (const [i, row] of rows.entries()) {
    if (!row.flags.length) continue
    detail.rows.push([
      indices?.[i] ?? i + 1,
      row.longestRun,
      score(row.sd, maxSD),
      score(100 * row.missingRate, missingPercent),
      ...fields(row, i).map((v) => (v === undefined || v === '' ? '—' : v)),
    ])
    if (detail.rows.length === 30) break
  }
  const report = [
    tx('## 问卷有效性筛查', '## Response screening'),
    tx(
      '共 {0} 条记录，{1} 条需核查。各项标记可重叠，保留全部记录。',
      'Of {0} responses, {1} were flagged for review. Flags can overlap. All records were retained.',
      rows.length,
      flagged,
    ),
    tableMarkdown(summary),
    tx(
      '题目顺序为 {0}。缺失会中断连续同答，个体内样本标准差按已答题目计算，少于两题时无定义。',
      'Item order: {0}. Missing answers break runs. Within-person sample SD requires at least two answered items.',
      variables.map(reportLabel).join(tx('、', ', ')),
    ),
    attention.length &&
      tx(
        '注意力检测的指定答案为 {0}。',
        'Expected answers: {0}.',
        attention
          .map(({ variable, expected }) => reportLabel(variable) + ' = ' + reportLabel(expected))
          .join(tx('、', ', ')),
      ),
    flagged && '### ' + detail.title,
    flagged > detail.rows.length &&
      tx(
        '按行序列出前 {0} 条，完整明细可在当前结果中下载。',
        'Showing the first {0} in row order. Download the current results for all rows.',
        detail.rows.length,
      ),
    flagged && tableMarkdown(detail),
  ]
    .filter(Boolean)
    .join('\n\n')
  return {
    report,
    tables: flagged ? [summary, detail] : [summary],
    attachment: detailCsv(headers, records()),
  }
}
