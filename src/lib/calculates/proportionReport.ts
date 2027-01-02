import { countTotal, twoProportionTest, type TwoProportionOptions } from 'psychpen/categorical'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { formatStatistic, inlineP, markBounded } from '../utils'
import { sampleSize, stat } from './analysisResult'
import { completeRows, encodeGroups } from './groups'
import { reportLabel } from './reportLabel'

type Columns = { variable: string; group: string; count?: string }

export function proportionGroups(rows: DataRow[], { variable, group, count }: Columns) {
  const valid = completeRows(rows, count ? [count] : [], [variable, group])
  const weights = valid.map((row) => (count ? Number(row[count]) : 1))
  if (count) countTotal(weights)
  return { valid, weights, ...encodeGroups(valid, group, 2) }
}

export function proportionReport(
  rows: DataRow[],
  {
    variable,
    group,
    count,
    event,
    alternative = 'two.sided',
    alpha = 0.05,
    correct = true,
  }: Columns & TwoProportionOptions & { event: string },
) {
  const { valid, weights, labels, codes } = proportionGroups(rows, { variable, group, count })
  const outcome = encodeGroups(valid, variable, 2)
  const target = outcome.labels.indexOf(event)
  if (target < 0)
    throw new Error(tx('请填写目标事件的原始值', 'Enter the raw value for the target event.'))
  const events: [number, number] = [0, 0],
    totals: [number, number] = [0, 0]
  weights.forEach((w, i) => {
    totals[codes[i]] += w
    if (outcome.codes[i] === target) events[codes[i]] += w
  })
  const result = twoProportionTest(events, totals, { alternative, alpha, correct })
  const [a, b] = labels.map(reportLabel)
  const direction = { 'two.sided': '≠', less: '＜', greater: '＞' }[alternative]
  const level = Number((100 * (1 - alpha)).toPrecision(12))
  const { table, tables } = pub.createTables()
  const report = [
    tx('## 两独立样本比例检验', '## Two independent proportions'),
    tx(
      '“{0}”取“{1}”的比例差（“{2}”减“{3}”）为 {4}，{5}% CI {6}。',
      'The difference in the proportion of “{0}” equal to “{1}” (“{2}” minus “{3}”) was {4}, {5}% CI {6}.',
      reportLabel(variable),
      reportLabel(event),
      a,
      b,
      markBounded(result.difference),
      level,
      pub.display(pub.boundedCI(...result.ci), true),
    ),
    table(
      tx('分组事件比例', 'Event proportions by group'),
      [group, tx('事件次数', 'Events'), 'n', tx('比例', 'Proportion')],
      labels.map((name, i) => [name, events[i], totals[i], pub.bounded(result.proportions[i])]),
    ),
    tx(
      '备择假设为比例差 {0} 0。{1}<i>z</i> = {2}，{3}。',
      'The alternative is a difference {0} 0. {1}<i>z</i> = {2}, {3}.',
      direction,
      alternative === 'two.sided'
        ? tx('χ²(1) = {0}，', 'χ²(1) = {0}, ', stat(result.chiSquare))
        : '',
      stat(result.z),
      inlineP(result.p, alpha),
    ),
    (
      sampleSize(valid.length, rows.length) +
      (count ? tx('频数列为“{0}”。', 'Counts from “{0}”. ', reportLabel(count)) : '') +
      (result.correction > 0
        ? tx('已做 Yates 连续性校正。', 'Yates’ continuity correction applied.')
        : tx('未做连续性校正。', 'No continuity correction.'))
    ).trimEnd(),
    result.minExpected < 5
      ? tx(
          '最小期望频数为 {0}，小于 5。可在交叉表查看 Fisher 双侧精确检验。',
          'The smallest expected count is {0}, below 5. See Crosstabs for Fisher’s two-sided exact test.',
          formatStatistic(result.minExpected, 2, false, [5]),
        )
      : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables }
}
