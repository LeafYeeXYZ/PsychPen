import {
  aggregateTrials,
  type TrialContrast,
  type TrialExclusion,
  type TrialMetric,
  type TrialOptions,
  type TrialOutcome,
  type TrialResult,
} from 'psychpen/descriptive'

import type { DataRow, Variable } from '../../types'
import { calculate } from '../calculates/pipeline'
import { sourceRows } from '../calculates/sourceRows'
import { translators, tx, type Translate } from '../locale'
import { missingRule } from './fields'

export type Layout = 'long' | 'wide'
export interface ExperimentSettings extends TrialOptions {
  subject: string
  rt: string
  conditions?: string[]
  practice?: { column: string; value: string }
  outcome?: { column: string; correct: string; error: string; omission?: string }
}
export interface TrialStep extends ExperimentSettings {
  kind: 'experiment'
  filter: string
  seed: number
  english: boolean
}
export type ExperimentStep = TrialStep & { layout: Layout }
export type TrialReason = TrialExclusion | 'filtered' | 'valid'
export interface TrialReview {
  result: TrialResult
  reasons: TrialReason[]
  counts: Partial<Record<TrialReason, number>>
}

export function reviewTrials(
  data: DataRow[],
  columns: Variable[],
  step: TrialStep,
  positions?: number[],
): TrialReview {
  const {
    subject,
    rt,
    conditions = [],
    practice,
    outcome,
    minRT,
    maxRT,
    trim,
    sd,
    contrasts,
  } = step
  const sources = new Map(columns.filter((c) => !c.derived).map((c) => [c.name, c]))
  const names = [subject, rt, ...conditions]
  if (practice) names.push(practice.column)
  if (outcome) names.push(outcome.column)
  if (!subject || !rt || new Set(names).size !== names.length)
    throw new Error(
      tx(
        '请选择被试 ID 和反应时，各项须使用不同的源变量',
        'Select a subject ID and RT. Use a distinct source column for each role.',
      ),
    )
  if (practice && !practice.value.trim())
    throw new Error(tx('请填写练习试次编码', 'Enter a practice code.'))
  if (outcome) {
    const codes = [outcome.correct, outcome.error]
    if (outcome.omission) codes.push(outcome.omission)
    if (codes.some((c) => !c.trim()) || new Set(codes).size !== codes.length)
      throw new Error(
        tx(
          '正确、错误和遗漏须使用不同的编码',
          'Use distinct codes for correct, error and omission.',
        ),
      )
  }
  if (!positions && step.filter.trim()) {
    const { dataRows, unfiltered } = calculate(columns, data, step.filter, step.seed)
    positions = sourceRows(dataRows, unfiltered)
    if (!positions)
      throw new Error(
        tx('无法对应原行号，请重新应用筛选', 'Reapply the filter to recover original row numbers.'),
      )
  }
  const n = positions?.length ?? data.length
  if (!n) throw new Error(tx('筛选后没有可用记录', 'No observations remain after filtering.'))
  function read(name: string) {
    const col = sources.get(name)
    if (!col) throw new Error(tx('找不到源变量「{0}」', 'Source column “{0}” not found.', name))
    return Array.from({ length: n }, (_, i) => {
      const row = data[positions ? positions[i] - 1 : i]
      const value = Object.hasOwn(row, name) ? row[name] : undefined
      return missingRule(value, col) || (typeof value === 'string' && !value.trim())
        ? undefined
        : value
    })
  }
  const isPractice =
    practice && read(practice.column).map((v) => v !== undefined && String(v) === practice.value)
  const ids = read(subject)
  const groups = conditions.map(read)
  // Non-trial rows may contain instructions instead of response codes or numeric times.
  function skipped(i: number) {
    return isPractice?.[i] || ids[i] === undefined || groups.some((group) => group[i] === undefined)
  }
  const responses =
    outcome &&
    read(outcome.column).map((v, i): TrialOutcome => {
      if (skipped(i) || v === undefined || String(v) === outcome.omission) return 'omission'
      if (String(v) === outcome.correct) return 'correct'
      if (String(v) === outcome.error) return 'error'
      throw new Error(
        tx(
          '筛选前第 {0} 行的反应编码无法识别，请核对编码',
          'Unrecognized response code in original row {0}. Check the codes.',
          positions?.[i] ?? i + 1,
        ),
      )
    })
  const times = read(rt).map((v, i) => {
    if (v === undefined || (responses ? responses[i] !== 'correct' : skipped(i))) return
    if (typeof v !== 'number')
      throw new Error(
        tx(
          '筛选前第 {0} 行的反应时不是数值，请核对缺失编码',
          'Non-numeric RT in original row {0}. Check the missing codes.',
          positions?.[i] ?? i + 1,
        ),
      )
    return v
  })
  const result = aggregateTrials(
    {
      subject: ids,
      conditions: groups,
      rt: times,
      practice: isPractice,
      outcome: responses,
    },
    { minRT, maxRT, trim, sd, contrasts },
  )
  const reasons = Array<TrialReason>(data.length).fill('filtered')
  const counts: TrialReview['counts'] = { filtered: data.length - n }
  result.reasons.forEach((reason, i) => {
    const key = reason ?? 'valid'
    reasons[positions ? positions[i] - 1 : i] = key
    counts[key] = (counts[key] ?? 0) + 1
  })
  return { result, reasons, counts }
}

export function trialLabels(tr: Translate): Record<TrialReason, string> {
  return {
    valid: tr('有效', 'Valid'),
    filtered: tr('筛选排除', 'Filtered out'),
    practice: tr('练习', 'Practice'),
    missingGroup: tr('被试或条件缺失', 'Missing ID or condition'),
    error: tr('错误', 'Error'),
    omission: tr('遗漏', 'Omission'),
    missingRT: tr('反应时缺失', 'Missing RT'),
    tooFast: tr('低于下限', 'Below minimum'),
    tooSlow: tr('高于上限', 'Above maximum'),
    outlier: tr('超出标准差范围', 'SD outlier'),
  }
}
export function metricLabels(tr: Translate): Record<TrialMetric | 'total', string> {
  return {
    mean: tr('反应时均值', 'Mean RT'),
    median: tr('反应时中位数', 'Median RT'),
    sd: tr('反应时标准差', 'RT SD'),
    valid: tr('有效次数', 'Valid RTs'),
    total: tr('试次数', 'Trials'),
    accuracy: tr('正确率', 'Accuracy'),
    errorRate: tr('错误率', 'Error rate'),
    omissionRate: tr('遗漏率', 'Omission rate'),
  }
}
export function metrics(rates: boolean): TrialMetric[] {
  return rates
    ? ['mean', 'median', 'sd', 'valid', 'accuracy', 'errorRate', 'omissionRate']
    : ['mean', 'median', 'sd', 'valid']
}
export function levelName(levels: readonly (string | number)[]) {
  return levels
    .map((v) =>
      typeof v === 'string' && (String(Number(v)) === v || /[·−"]/u.test(v))
        ? JSON.stringify(v)
        : v,
    )
    .join(' · ')
}
export function differenceName({ metric, left, right }: TrialContrast, tr: Translate) {
  return metricLabels(tr)[metric] + ' Δ (' + levelName(left) + ' − ' + levelName(right) + ')'
}
export function uniqueNames(existing: string[]) {
  const used = new Set(existing)
  return (base: string) => {
    let name = base
    for (let i = 2; used.has(name); i++) name = base + '_' + i
    used.add(name)
    return name
  }
}

export function aggregateTable(
  { long, wide, levels }: TrialResult,
  step: TrialStep,
  layout: Layout,
  names: string[],
) {
  const { subject, conditions = [], contrasts = [] } = step
  const tr = translators[step.english ? 'en' : 'zh']
  const labels = metricLabels(tr)
  const keys: (TrialMetric | 'total')[] = [...metrics(!!step.outcome), 'total']
  const unique = uniqueNames(names)
  const isWide = layout === 'wide'
  const total = isWide ? wide.length : long.length
  const width =
    1 + (isWide ? contrasts.length + levels.length * keys.length : conditions.length + keys.length)
  if (width > 16384 || total * width > 5000000)
    throw new Error(
      tx(
        '汇总表超过 16384 列或 500 万个单元格，请减少条件或改用其他表形',
        'The summary would exceed 16,384 columns or five million cells. Reduce conditions or switch layouts.',
      ),
    )
  const head = isWide
    ? [
        subject,
        ...contrasts.map((c) => unique(differenceName(c, tr))),
        ...keys.flatMap((key) =>
          levels.map((level) => unique(labels[key] + (level.length ? '@' + levelName(level) : ''))),
        ),
      ]
    : [subject, ...conditions, ...keys.map((key) => unique(labels[key]))]
  function cell(i: number, j: number) {
    if (!isWide) {
      const item = long[i]
      if (!j) return item.subject
      if (j <= conditions.length) return item.levels[j - 1]
      return item[keys[j - 1 - conditions.length]] ?? undefined
    }
    const person = wide[i]
    if (!j) return person.subject
    if (j <= contrasts.length) return person.differences[j - 1] ?? undefined
    const offset = j - 1 - contrasts.length
    return (
      person.cells[offset % levels.length]?.[keys[Math.floor(offset / levels.length)]] ?? undefined
    )
  }
  return { head, total, cell }
}

export function materialize({ head, total, cell }: ReturnType<typeof aggregateTable>) {
  if (!total) throw new Error(tx('没有可汇总的试次', 'No trials available to summarize.'))
  const data: DataRow[] = Array.from({ length: total }, (_, i) =>
    Object.fromEntries(head.map((name, j) => [name, cell(i, j)])),
  )
  return { data, columns: head.map((name) => ({ name })) }
}

export function replayExperiment(data: DataRow[], columns: Variable[], step: ExperimentStep) {
  const { result } = reviewTrials(data, columns, step)
  return materialize(
    aggregateTable(
      result,
      step,
      step.layout,
      columns.filter((c) => !c.derived).map((c) => c.name),
    ),
  )
}
