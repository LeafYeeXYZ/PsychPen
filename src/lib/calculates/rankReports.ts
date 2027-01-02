import { median, quantile, sortedCopy } from 'psychpen/descriptive'
import { rankComparison, rankSummary } from 'psychpen/ranks'
import type { Alternative } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { inlineP, markBounded } from '../utils'
import { adjust } from './adjust'
import { adjustments, adjustmentLabels, rankDirections } from './analysisOptions'
import { sampleSize, stat } from './analysisResult'
import {
  calculationBreaks,
  checkPairCount,
  completeRows,
  splitGroups,
  uniqueVariables,
} from './groups'
import { reportLabel } from './reportLabel'

export type Adjustment = (typeof adjustments)[number]
export type RankKind = 'mann' | 'wilcoxon' | 'kruskal' | 'friedman'
export type RankOptions = {
  value?: string
  group?: string
  variables?: string[]
  alternative?: Alternative
  correction?: Adjustment
}

export async function rankReport(
  rows: DataRow[],
  options: RankOptions,
  kind: RankKind,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  const paired = kind === 'wilcoxon' || kind === 'friedman'
  const omnibus = kind === 'kruskal' || kind === 'friedman'
  const { value, group, variables = [], alternative = 'two.sided', correction = 'holm' } = options
  let labels: string[], samples: number[][], n: number
  if (paired) {
    if (omnibus ? variables.length < 3 : variables.length !== 2)
      throw new Error(
        omnibus
          ? tx('请选择至少三个配对测量列', 'Select at least three paired measurement columns.')
          : tx('请按顺序选择两个配对测量列', 'Select two paired measurement columns in order.'),
      )
    checkPairCount(variables.length)
    const valid = completeRows(rows, variables)
    n = valid.length
    if (n < 2)
      throw new Error(tx('至少需要两对完整记录', 'At least two complete pairs are required.'))
    samples = variables.map((name) => valid.map((row) => Number(row[name])))
    labels = variables
  } else {
    if (!value || !group)
      throw new Error(
        tx('请选择数值变量和分组变量', 'Choose a numeric variable and a grouping variable.'),
      )
    uniqueVariables([value, group])
    const groups = splitGroups(rows, value, group)
    labels = groups.groups
    if (omnibus ? labels.length < 3 : labels.length !== 2)
      throw new Error(
        omnibus
          ? tx('需要至少三个有效组别', 'At least three valid groups are required.')
          : tx('需要恰好两个有效组别', 'Exactly two valid groups are required.'),
      )
    checkPairCount(labels.length)
    samples = groups.data
    n = samples.reduce((total, sample) => total + sample.length, 0)
  }
  const direction = omnibus ? 'two.sided' : alternative
  const { meanRanks, statistic: test, df, p, pooled } = rankSummary(samples, paired)
  if (omnibus && !Number.isFinite(test))
    throw new Error(
      tx('秩没有变异，无法检验组间差异', 'All ranks are equal. No group difference can be tested.'),
    )
  const compare = rankComparison(paired, direction)
  const stats = []
  for (let i = 0; i < samples.length - 1; i++)
    for (let j = i + 1; j < samples.length; j++) {
      stats.push({ i, j, ...compare(samples[i], samples[j], pooled) })
      await pause()
    }
  signal.throwIfAborted()
  if (!omnibus && !Number.isFinite(stats[0].p))
    throw new Error(
      paired
        ? tx('所有配对差值均为零，无法检验', 'All paired differences are zero.')
        : tx('所有数值相同，无法检验', 'All observations are identical.'),
    )
  const adjusted = omnibus
    ? adjust(
        stats.map((row) => row.p),
        correction,
      )
    : []
  const { table, tables } = pub.createTables()
  const title = {
    mann: tx('Mann–Whitney U 检验', 'Mann–Whitney U test'),
    wilcoxon: tx('Wilcoxon 符号秩检验', 'Wilcoxon signed-rank test'),
    kruskal: tx('Kruskal–Wallis H 检验', 'Kruskal–Wallis H test'),
    friedman: tx('Friedman 检验', 'Friedman test'),
  }[kind]
  const parts = [
    `## ${title}`,
    sampleSize(n, rows.length) +
      (paired
        ? tx(
            '按同一行配对，秩均值在每名被试内计算。',
            'Rows define pairs. Mean ranks use within-participant rankings.',
          )
        : tx(
            '比较“{0}”在“{1}”各组的分布，秩均值按全样本计算。',
            'Compare distributions of “{0}” across levels of “{1}”. Mean ranks use the pooled sample.',
            reportLabel(value ?? ''),
            reportLabel(group ?? ''),
          )),
    table(
      tx('描述统计', 'Descriptive statistics'),
      [
        tx('组别或测量', 'Group or measure'),
        'n',
        tx('中位数', 'Median'),
        'Q1',
        'Q3',
        tx('秩均值', 'Mean rank'),
      ],
      samples.map((s, i) => {
        const sorted = sortedCopy(s)
        return [
          labels[i],
          s.length,
          pub.value(median(sorted, true)),
          pub.value(quantile(sorted, 0.25, true)),
          pub.value(quantile(sorted, 0.75, true)),
          pub.value(meanRanks[i]),
        ]
      }),
    ),
  ]
  if (omnibus) {
    const effect = paired
      ? `Kendall’s <i>W</i> = ${markBounded(test / (n * df))}`
      : tx('秩 ε² = {0}', 'Rank ε² = {0}', markBounded(test / (n - 1)))
    parts.push(
      tx(
        '{0}({1}) = {2}，{3}，{4}。已校正并列秩。',
        '{0}({1}) = {2}, {3}, {4}. Ranks are corrected for ties.',
        paired ? 'χ²' : '<i>H</i>',
        df,
        stat(test),
        inlineP(p),
        effect,
      ),
      tx(
        '### 两两比较 · 对全部 {1} 对采用 {0} 校正',
        '### Pairwise comparisons · {0} adjustment across all {1} pairs',
        adjustmentLabels[correction],
        stats.length,
      ),
    )
  }
  parts.push(
    [
      rankDirections()[direction] + tx('检验。', ' test.'),
      paired
        ? tx(
            '<i>V</i> 是 A − B 的正秩和，计算时排除零差。',
            '<i>V</i> sums the positive ranks of nonzero differences A − B.',
          )
        : tx('<i>U</i> 按第一组 A 计算。', '<i>U</i> refers to group A.'),
      tx(
        '秩二列相关 <i>r</i> 为正表示 A 倾向于较大。',
        'Positive rank-biserial <i>r</i> favors larger values in A.',
      ),
      stats.some((row) => row.tied) ? tx('并列值取平均秩。', 'Ties use average ranks.') : '',
      stats.some((row) => !row.exact && Number.isFinite(row.p))
        ? tx('正态近似使用连续性校正。', 'Normal approximations include a continuity correction.')
        : '',
      stats.some((row) => !Number.isFinite(row.p))
        ? paired
          ? tx(
              '差值全为零的比较无法检验（—），仍计入校正。',
              'Pairs with all differences zero cannot be tested (—) but count toward the adjustment.',
            )
          : tx(
              '两组所有观测值相同的比较无法检验（—），仍计入校正。',
              'Pairs with all observations identical cannot be tested (—) but count toward the adjustment.',
            )
        : '',
    ]
      .filter(Boolean)
      .join(tx('', ' ')),
    table(
      omnibus ? tx('两两比较', 'Pairwise comparisons') : title,
      [
        'A',
        'B',
        paired ? 'V' : 'U',
        'p',
        ...(omnibus ? [tx('校正 p', 'Adjusted p')] : []),
        tx('秩二列 r', 'Rank-biserial r'),
        ...(paired ? [tx('零差数', 'Zero differences')] : []),
        tx('并列数', 'Tied observations'),
        tx('方法', 'Method'),
      ],
      stats.map(({ i, j, statistic, p: raw, effect, zero, tied, exact }, index) => [
        labels[i],
        labels[j],
        Number.isFinite(statistic) ? statistic : '—',
        pub.probability(raw),
        ...(omnibus ? [pub.probability(adjusted[index])] : []),
        pub.bounded(effect),
        ...(paired ? [zero] : []),
        tied,
        Number.isFinite(raw)
          ? exact
            ? tx('精确', 'Exact')
            : tx('正态近似', 'Normal approximation')
          : '—',
      ]),
    ),
  )
  return { report: parts.join('\n\n'), tables }
}
