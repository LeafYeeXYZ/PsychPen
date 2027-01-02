import { demographicDifferences, type DemographicTest } from 'psychpen/demographics'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../catalog'
import { tx } from '../locale'
import { menuName } from '../menu'
import {
  bounded,
  probability,
  tableMarkdown,
  value,
  type Cell,
  type ResultTable,
} from '../publication/table'
import { inlineP } from '../utils'
import { adjustmentLabels } from './analysisOptions'
import type { DemographicInput } from './runDemographics'

interface Comparison {
  labels: string[]
  test?: DemographicTest
  reason?: string
}

function testName(test: DemographicTest) {
  if (test.kind === 'welchT') return 'Welch t'
  if (test.kind === 'welchF') return 'Welch F'
  if (test.kind === 'U')
    return test.exact ? tx('U（精确）', 'U (exact)') : tx('U（近似）', 'U (approx.)')
  return test.kind
}

function degrees(df?: number): Cell {
  return df !== undefined && Number.isInteger(df) ? df : value(df)
}

function comparisonTable(
  id: string,
  title: string,
  keys: string[],
  comparisons: Comparison[],
  sample: string,
  adjusted: boolean,
): ResultTable {
  const df = comparisons.some(({ test }) => test?.df !== undefined)
  const df2 = comparisons.some(({ test }) => test?.df2 !== undefined)
  const failed = comparisons.some(({ test }) => !test)
  return {
    id,
    title,
    sample,
    repeat: keys.length,
    headers: [
      ...keys,
      tx('检验', 'Test'),
      tx('统计量', 'Statistic'),
      ...(df ? [df2 ? 'df₁' : 'df'] : []),
      ...(df2 ? ['df₂'] : []),
      'p',
      ...(adjusted ? [tx('校正 p', 'Adj. p')] : []),
      tx('效应量', 'Effect'),
      ...(failed ? [tx('未检验原因', 'Reason not tested')] : []),
    ],
    rows: comparisons.map(({ labels, test, reason }) => [
      ...labels,
      test ? testName(test) : '—',
      value(test?.statistic),
      ...(df ? [degrees(test?.df)] : []),
      ...(df2 ? [degrees(test?.df2)] : []),
      test ? probability(test.p) : '—',
      ...(adjusted ? [test ? probability(test.adjusted) : '—'] : []),
      test
        ? test.kind === 't' || test.kind === 'welchT'
          ? value(test.effect)
          : bounded(test.effect)
        : '—',
      ...(failed ? [reason ?? ''] : []),
    ]),
  }
}

export function demographicReport({ groups, outcomes, options }: DemographicInput) {
  const { correction = 'holm', method = 'welch', postHoc } = options
  const results = demographicDifferences(groups, outcomes, { method, correction, postHoc })
  const keys = [tx('分组列', 'Factor'), tx('因变量', 'Outcome')]
  const sample = tx(
    '每个组合仅纳入分组变量与因变量均有效的记录。',
    'Each comparison uses cases with both the factor and outcome observed.',
  )
  const overall: Comparison[] = []
  const pairs: Comparison[] = []
  const summaries: Cell[][] = []
  for (const result of results) {
    const labels = [options.groups[result.group], options.outcomes[result.outcome]]
    overall.push({ labels, test: result.test, reason: result.reason })
    for (const { label, n, mean, sd } of result.groups)
      summaries.push([...labels, label, n, value(mean), value(sd)])
    for (const { i, j, test, reason } of result.pairs)
      pairs.push({
        labels: [...labels, result.groups[i].label, result.groups[j].label],
        test,
        reason,
      })
  }

  const corrected = correction !== 'none'
  const adjustment = corrected ? adjustmentLabels[correction] : ''
  const tested = overall.flatMap(({ test }) => (test ? [test] : []))
  const count = tested.filter((test) => test.adjusted < 0.05).length
  const parts = ['## ' + menuName(methods.DEMOGRAPHICS)]
  if (tested.length === 1) {
    const result = inlineP(tested[0].adjusted)
    parts.push(
      corrected
        ? tx(
            '总体检验经 {0} 校正后 {1}。',
            'The overall test yielded {0}-adjusted {1}.',
            adjustment,
            result,
          )
        : tx('总体检验未经校正，{0}。', 'The overall test yielded unadjusted {0}.', result),
    )
  } else if (tested.length)
    parts.push(
      tx(
        '{0} 项总体检验中，有 {1} 项{2} <i>p</i> < .05。',
        'Of {0} overall tests, {1} had {2} <i>p</i> < .05.',
        tested.length,
        count,
        corrected ? tx('经 {0} 校正后', '{0}-adjusted', adjustment) : tx('的原始', 'unadjusted'),
      ),
    )
  if (tested.length < overall.length)
    parts.push(
      tx(
        '有 {0} 个组合无法检验，原因见表。',
        'The table gives reasons for unavailable tests ({0}).',
        overall.length - tested.length,
      ),
    )
  const tables: ResultTable[] = [
    comparisonTable(
      'demographics',
      tx('组间差异', 'Group differences'),
      keys,
      overall,
      sample,
      corrected,
    ),
  ]
  if (summaries.length)
    tables.push({
      id: 'groupStats',
      title: tx('分组描述统计', 'Group descriptives'),
      sample,
      repeat: 3,
      headers: [...keys, tx('组别', 'Group'), 'n', 'M', 'SD'],
      rows: summaries,
    })
  if (pairs.length)
    tables.push(
      comparisonTable(
        'demographicPairs',
        tx('事后两两比较', 'Post hoc comparisons'),
        [...keys, tx('组 A', 'Group A'), tx('组 B', 'Group B')],
        pairs,
        sample,
        corrected,
      ),
    )

  const notes = [sample]
  if (results.some((result) => result.groups.some(({ n }) => n === 1)))
    notes.push(
      tx('组内只有 1 个观测时无法估计标准差。', 'A group with one observation has no sample SD.'),
    )
  if (corrected)
    notes.push(
      pairs.length
        ? tx(
            '{0} 校正涵盖全部计划的总体检验。各组合内的两两比较分别校正。',
            '{0} adjustment covers all planned overall tests. Each set of pairwise comparisons is adjusted separately.',
            adjustment,
          )
        : tx(
            '{0} 校正涵盖全部计划的总体检验。',
            '{0} adjustment covers all planned overall tests.',
            adjustment,
          ),
    )
  else if (overall.length > 1 || pairs.length)
    notes.push(tx('未作多重比较校正。', 'No adjustment for multiple comparisons.'))
  const tests = [...tested, ...pairs.flatMap(({ test }) => (test ? [test] : []))]
  if (tests.some(({ kind }) => kind === 't' || kind === 'welchT'))
    notes.push(
      tx(
        't 检验的 Cohen’s d 以合并标准差为单位，方向为第一组减第二组。',
        'Cohen’s d for t tests uses the pooled SD and the first group minus the second.',
      ),
    )
  if (tests.some(({ kind }) => kind === 'F' || kind === 'welchF'))
    notes.push(tx('F 检验报告样本 η²。', 'F tests report sample η².'))
  if (tests.some(({ kind }) => kind === 'U'))
    notes.push(
      tx(
        'Mann–Whitney U 按第一组计算。秩二列相关为正表示第一组取值倾向于较大。',
        'Mann–Whitney U refers to the first group. A positive rank-biserial correlation favors larger values in that group.',
      ),
    )
  if (tests.some(({ kind }) => kind === 'H'))
    notes.push(tx('Kruskal–Wallis H 检验报告秩 ε²。', 'Kruskal–Wallis H tests report rank ε².'))
  for (const table of tables) {
    parts.push('### ' + table.title, tableMarkdown(table))
    if (table === tables[0]) parts.push(notes.join(tx('', ' ')))
  }
  return { report: parts.join('\n\n'), tables }
}
