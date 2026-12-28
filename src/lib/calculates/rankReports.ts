import type { DataRow } from '../../types'
import { tx } from '../locale'
import { median, quantile, sortedCopy } from '../statistics/base'
import { rankComparison, rankSummary } from '../statistics/nonparam/rankTests'
import type { Alternative } from '../statistics/ttest/inference'
import { adjust } from './adjust'
import { adjustments, adjustmentLabels, rankDirections } from './analysisOptions'
import { probability, sampleSize, stat, table } from './analysisResult'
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
  const names = labels.map(reportLabel)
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
          names[i],
          s.length,
          stat(median(sorted, true)),
          stat(quantile(sorted, 0.25, true)),
          stat(quantile(sorted, 0.75, true)),
          stat(meanRanks[i]),
        ]
      }),
    ),
  ]
  if (omnibus) {
    const effect = paired
      ? `Kendall’s W = ${stat(test / (n * df))}`
      : tx('秩 ε² = {0}', 'Rank ε² = {0}', stat(test / (n - 1)))
    parts.push(
      tx(
        '{0}({1}) = {2}，p = {3}，{4}。已校正并列秩。',
        '{0}({1}) = {2}, p = {3}, {4}. Ranks are corrected for ties.',
        paired ? 'χ²' : 'H',
        df,
        stat(test),
        probability(p),
        effect,
      ),
      tx(
        '### 两两比较 · {0} 校正',
        '### Pairwise comparisons · {0} adjustment',
        adjustmentLabels[correction],
      ),
    )
  }
  parts.push(
    tx(
      '{0}{1}检验。并列值取平均秩，表中列出参与并列的观测数。秩二列相关 r 为正表示 A 倾向于较大。',
      '{0}{1} test. Ties receive average ranks. The table gives the number of tied observations. Positive rank-biserial r favors larger values in A.',
      paired
        ? tx(
            '配对 Wilcoxon 符号秩检验按 A − B 计算，差值保留 12 位有效数字，去除零差后按绝对值取秩。V 为正秩和。',
            'Wilcoxon uses A − B, rounded to 12 significant digits. Nonzero absolute differences are ranked. V sums the positive ranks. ',
          )
        : tx('Mann–Whitney U 按第一组 A 计算。', 'Mann–Whitney U refers to group A. '),
      rankDirections()[direction],
    ),
    table(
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
        names[i],
        names[j],
        stat(statistic),
        probability(raw),
        ...(omnibus ? [probability(adjusted[index])] : []),
        stat(effect),
        ...(paired ? [zero] : []),
        tied,
        Number.isFinite(raw)
          ? exact
            ? tx('精确', 'Exact')
            : tx('正态近似', 'Normal approximation')
          : '—',
      ]),
    ),
    tx(
      '{0}小于 50 时使用精确分布，否则使用含连续性校正的正态近似。无有效差异的比较用“—”标记。',
      'Exact when {0} below 50. Larger samples use a continuity-corrected normal approximation. A dash marks comparisons with no valid differences.',
      paired
        ? tx('非零差值数', 'the number of nonzero differences is')
        : tx('两组样本量分别', 'both sample sizes are'),
    ),
  )
  return parts.join('\n\n')
}
