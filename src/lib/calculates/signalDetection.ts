import {
  countTotal,
  signalDetection,
  type SignalDetectionCorrection,
  type SignalDetectionCounts,
} from 'psychpen/categorical'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { bounded, tableMarkdown, value, type ResultTable } from '../publication/table'
import { sampleSize, stat } from './analysisResult'
import { completeRows } from './groups'
import { reportLabel } from './reportLabel'

interface Options {
  stimulus: string
  signal: string
  response: string
  yes: string
  groups?: string[]
  count?: string
  correction?: SignalDetectionCorrection
}

function detectionGroups(
  rows: DataRow[],
  { stimulus, signal, response, yes, groups = [], count }: Options,
) {
  const valid = completeRows(rows, count ? [count] : [], [stimulus, response, ...groups])
  if (count) countTotal(valid.map((row) => Number(row[count])))
  const cells = new Map<string, { labels: string[]; counts: SignalDetectionCounts }>()
  const stimuli = new Set<string>()
  const responses = new Set<string>()
  const pooled: string[] = []
  for (const row of valid) {
    const actual = String(row[stimulus])
    const answer = String(row[response])
    stimuli.add(actual)
    responses.add(answer)
    if (stimuli.size > 2 || responses.size > 2)
      throw new Error(
        tx('刺激和反应都须为二分类变量', 'Stimulus and response must both be binary.'),
      )
    const n = count ? Number(row[count]) : 1
    if (!n) continue
    const labels = groups.length ? groups.map((key) => String(row[key])) : pooled
    const key = groups.length ? JSON.stringify(labels) : ''
    let group = cells.get(key)
    if (!group) {
      group = { labels, counts: { hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0 } }
      cells.set(key, group)
    }
    if (actual === signal) {
      if (answer === yes) group.counts.hits += n
      else group.counts.misses += n
    } else if (answer === yes) group.counts.falseAlarms += n
    else group.counts.correctRejections += n
  }
  if (!stimuli.has(signal) || !signal)
    throw new Error(tx('请填写有信号的原始取值', 'Enter the raw value for signal present.'))
  if (!yes || (responses.size === 2 && !responses.has(yes)))
    throw new Error(tx('请填写回答“有”的原始取值', 'Enter the raw value for a yes response.'))
  return {
    cells,
    sample: sampleSize(valid.length, rows.length).trimEnd(),
    allNo: !responses.has(yes),
  }
}

export function signalDetectionReport(rows: DataRow[], options: Options) {
  const { stimulus, signal, response, yes, groups = [], count, correction = 'extreme' } = options
  const { cells, sample, allNo } = detectionGroups(rows, options)
  const results = Array.from(cells.values(), ({ labels, counts }) => ({
    labels,
    ...counts,
    result:
      counts.hits + counts.misses && counts.falseAlarms + counts.correctRejections
        ? signalDetection(counts, correction)
        : undefined,
  }))
  if (!results.some((r) => r.result))
    throw new Error(
      tx('每组需同时包含有信号和无信号的试次', 'Each group needs both signal and noise trials.'),
    )
  const indices: ResultTable = {
    id: 'detection',
    title: tx('辨别力与反应偏向', 'Sensitivity and response bias'),
    sample,
    repeat: groups.length,
    headers: [
      ...groups,
      tx('辨别力 d′', 'Sensitivity d′'),
      tx('判断标准 c', 'Criterion c'),
      tx('似然比 β', 'Likelihood ratio β'),
      tx('有信号试次', 'Signal trials'),
      tx('无信号试次', 'Noise trials'),
    ],
    rows: results.map(({ labels, result, hits, misses, falseAlarms, correctRejections }) => [
      ...labels,
      value(result?.dPrime),
      value(result?.c),
      value(result?.beta),
      hits + misses,
      falseAlarms + correctRejections,
    ]),
  }
  const rates: ResultTable = {
    id: 'detection-rates',
    title: tx('观测四率', 'Observed rates'),
    sample,
    repeat: groups.length,
    headers: [
      ...groups,
      tx('击中率', 'Hit rate'),
      tx('漏报率', 'Miss rate'),
      tx('虚报率', 'False alarm rate'),
      tx('正确拒绝率', 'Correct rejection rate'),
    ],
    rows: results.map(({ labels, result }) => [
      ...labels,
      result ? bounded(result.hitRate) : '—',
      result ? bounded(result.missRate) : '—',
      result ? bounded(result.falseAlarmRate) : '—',
      result ? bounded(result.correctRejectionRate) : '—',
    ]),
  }
  const one = results.length === 1 ? results[0].result : undefined
  const extreme = results.some(
    (r) => r.result && !(r.hits && r.misses && r.falseAlarms && r.correctRejections),
  )
  const report = [
    tx('## 信号检测论', '## Signal detection theory'),
    one?.dPrime !== undefined && one.c !== undefined
      ? tx(
          '辨别力 <i>d</i>′ = {0}，判断标准 <i>c</i> = {1}。{2}',
          'Sensitivity <i>d</i>′ = {0} and criterion <i>c</i> = {1}. {2}',
          stat(one.dPrime),
          stat(one.c),
          one.c > 0
            ? tx('反应偏保守。', 'The response criterion was conservative.')
            : one.c < 0
              ? tx('反应偏宽松。', 'The response criterion was liberal.')
              : tx(
                  '判断标准位于两分布的中点。',
                  'The criterion was at the midpoint of the two distributions.',
                ),
        )
      : '',
    tableMarkdown(indices),
    results.some((r) => !r.result)
      ? tx(
          '缺少有信号或无信号试次的组只列试次数。',
          'Groups missing signal or noise trials show trial counts only.',
        )
      : '',
    correction === 'loglinear'
      ? tx(
          'd′、c 和 β 采用对数线性校正。',
          'The indices d′, c and β use the log-linear correction.',
        )
      : !extreme
        ? ''
        : correction === 'extreme'
          ? tx(
              'd′、c 和 β 只对 0 和 1 的比例做半个试次校正。',
              'For d′, c and β, the half-trial correction applies only to rates of 0 and 1.',
            )
          : tx(
              '比例为 0 或 1 且未校正时，d′、c 和 β 留空。',
              'Uncorrected rates of 0 or 1 leave d′, c and β unavailable.',
            ),
    tableMarkdown(rates),
    tx(
      '“{0}”为“{1}”表示有信号，“{2}”为“{3}”表示回答有。',
      '“{0}” = “{1}” denotes signal present and “{2}” = “{3}” denotes a yes response.',
      reportLabel(stimulus),
      reportLabel(signal),
      reportLabel(response),
      reportLabel(yes),
    ),
    allNo
      ? tx(
          '未观测到指定的“有”反应，所有反应均计为“无”。',
          'The specified yes response was absent. All responses were counted as no.',
        )
      : '',
    count ? tx('频数列为“{0}”。', 'Counts from “{0}”.', reportLabel(count)) : '',
    sample,
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables: [indices, rates] }
}
