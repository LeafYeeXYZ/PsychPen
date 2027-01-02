import { cochranQ, medianTest, twoSampleKS } from 'psychpen/ranks'
import type { Alternative } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { inlineP, markBounded } from '../utils'
import { sampleSize, stat } from './analysisResult'
import { completeRows, splitGroups, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

type Grouped = { value: string; group: string }
type MedianTies = 'below' | 'above' | 'omit'

export function medianReport(
  rows: DataRow[],
  { value, group, ties = 'below' }: Grouped & { ties?: MedianTies },
) {
  uniqueVariables([value, group])
  const { groups, data } = splitGroups(rows, value, group)
  const { median, statistic, df, p, above, below, equal, n, expected } = medianTest(data, ties)
  const total = data.reduce((sum, sample) => sum + sample.length, 0)
  const allocation = {
    below: tx(
      '等于中位数的观测计入低分组。',
      'Ties at the median count toward the lower category.',
    ),
    above: tx(
      '等于中位数的观测计入高分组。',
      'Ties at the median count toward the upper category.',
    ),
    omit: tx('等于中位数的观测不参与检验。', 'Ties at the median are excluded from the test.'),
  }
  const { table, tables } = pub.createTables()
  const parts = [
    tx('## Mood 中位数检验', '## Mood’s median test'),
    tx(
      '“{0}”的合并中位数为 {1}。比较“{2}”各组在中位数两侧的人数分布，χ²({3}) = {4}，{5}。',
      'The pooled median of “{0}” was {1}. Comparing the upper and lower counts across “{2}” gave χ²({3}) = {4}, {5}.',
      reportLabel(value),
      stat(median),
      reportLabel(group),
      df,
      stat(statistic),
      inlineP(p),
    ),
    sampleSize(total, rows.length) +
      allocation[ties] +
      (total !== n ? tx('检验样本量为 {0}。', ' The test used {0} observations.', n) : ''),
    table(
      tx('中位数两侧的频数', 'Counts by median category'),
      [
        tx('组别', 'Group'),
        tx('有效数', 'Valid n'),
        ties === 'omit' ? tx('剔除数', 'Excluded ties') : tx('其中等于中位数', 'Ties included'),
        ties === 'below' ? tx('≤ 中位数', '≤ median') : tx('低于中位数', 'Below median'),
        ties === 'above' ? tx('≥ 中位数', '≥ median') : tx('高于中位数', 'Above median'),
      ],
      groups.map((name, i) => [name, data[i].length, equal[i], below[i], above[i]]),
    ),
  ]
  if (expected.some((row) => row.some((count) => count < 5)))
    parts.push(
      tx(
        '部分期望频数小于 5，χ² 近似可能不够准确。',
        'Some expected counts are below 5. The χ² approximation may be inaccurate.',
      ),
    )
  return { report: parts.join('\n\n'), tables }
}

export function cochranReport(
  rows: DataRow[],
  { variables, event }: { variables: string[]; event: string },
) {
  if (variables.length < 3)
    throw new Error(tx('请至少选择三列二分类测量。', 'Select at least three binary measurements.'))
  const valid = completeRows(rows, [], variables)
  const levels = new Set<string>()
  const samples = variables.map((name) =>
    valid.map((row) => {
      const code = String(row[name])
      levels.add(code)
      if (levels.size > 2)
        throw new Error(
          tx(
            '各列须使用相同的两种类别编码。',
            'Use the same two category codes across all measurements.',
          ),
        )
      return Number(code === event)
    }),
  )
  if (!event || !levels.has(event))
    throw new Error(
      tx(
        '请选择完整记录中出现的目标事件原值。',
        'Choose a target value present in the complete cases.',
      ),
    )
  const { n, statistic, df, p, totals } = cochranQ(samples)
  const { table, tables } = pub.createTables()
  const report = [
    tx('## Cochran Q 检验', '## Cochran’s Q test'),
    tx(
      '比较同一批对象在各次测量中出现“{0}”的比例，<i>Q</i>({1}) = {2}，{3}。',
      'Comparing the proportions of “{0}” across repeated measurements gave <i>Q</i>({1}) = {2}, {3}.',
      reportLabel(event),
      df,
      stat(statistic),
      inlineP(p),
    ),
    sampleSize(n, rows.length).trimEnd(),
    table(
      tx('事件比例', 'Event rates'),
      [tx('测量', 'Measurement'), tx('事件次数', 'Event count'), tx('事件比例', 'Event rate')],
      variables.map((name, i) => {
        const percent = (100 * totals[i]) / n
        return [name, totals[i], pub.compound([percent], ['(%)'], percent.toFixed(2) + '%')]
      }),
    ),
  ].join('\n\n')
  return { report, tables }
}

export function ksGroups(rows: DataRow[], value: string, group: string) {
  uniqueVariables([value, group])
  const split = splitGroups(rows, value, group)
  if (split.groups.length !== 2)
    throw new Error(
      tx('分组变量须有两个有效组别。', 'Select a grouping variable with exactly two valid groups.'),
    )
  return split
}

export function twoSampleKSReport(
  rows: DataRow[],
  { value, group, alternative = 'two.sided' }: Grouped & { alternative?: Alternative },
) {
  const {
    groups,
    data: [x, y],
  } = ksGroups(rows, value, group)
  const { statistic, p, exact, tied } = twoSampleKS(x, y, alternative)
  const direction = {
    'two.sided': tx(
      '双侧，比较两条累积分布曲线的最大绝对差。',
      'Two-sided test of the largest absolute gap between the cumulative distributions.',
    ),
    greater: tx(
      '单侧，检验 A 组累积概率是否高于 B 组，即 A 组取值倾向于较小。',
      'One-sided test for a higher cumulative probability in A than in B, corresponding to lower values in A.',
    ),
    less: tx(
      '单侧，检验 A 组累积概率是否低于 B 组，即 A 组取值倾向于较大。',
      'One-sided test for a lower cumulative probability in A than in B, corresponding to higher values in A.',
    ),
  }
  const { table, tables } = pub.createTables()
  const parts = [
    tx('## 双样本 KS 检验', '## Two-sample Kolmogorov–Smirnov test'),
    tx(
      '比较“{0}”在“{1}”两组中的分布，<i>D</i> = {2}，{3} {4}。',
      'Comparing the distributions of “{0}” across the two groups of “{1}” gave <i>D</i> = {2}, {3} {4}.',
      reportLabel(value),
      reportLabel(group),
      markBounded(statistic),
      exact ? tx('精确', 'exact') : tx('渐近', 'asymptotic'),
      inlineP(p),
    ),
    table(
      tx('分组样本量', 'Group sizes'),
      [tx('顺序', 'Order'), tx('组别', 'Group'), 'n'],
      [
        ['A', groups[0], x.length],
        ['B', groups[1], y.length],
      ],
    ),
    sampleSize(x.length + y.length, rows.length) + direction[alternative],
  ]
  if (tied && !exact)
    parts.push(
      tx(
        '数据含并列值，连续分布下的渐近 p 值可能不够准确。',
        'Ties can affect the accuracy of the asymptotic p-value for continuous distributions.',
      ),
    )
  return { report: parts.join('\n\n'), tables }
}
