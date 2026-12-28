import type { DataRow } from '../../types'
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
      throw new Error(omnibus ? '请选择至少三个配对测量列' : '请按顺序选择两个配对测量列')
    checkPairCount(variables.length)
    const valid = completeRows(rows, variables)
    n = valid.length
    if (n < 2) throw new Error('至少需要两对完整记录')
    samples = variables.map((name) => valid.map((row) => Number(row[name])))
    labels = variables
  } else {
    if (!value || !group) throw new Error('请选择数值变量和分组变量')
    uniqueVariables([value, group])
    const groups = splitGroups(rows, value, group)
    labels = groups.groups
    if (omnibus ? labels.length < 3 : labels.length !== 2)
      throw new Error(omnibus ? '需要至少三个有效组别' : '需要恰好两个有效组别')
    checkPairCount(labels.length)
    samples = groups.data
    n = samples.reduce((total, sample) => total + sample.length, 0)
  }
  const direction = omnibus ? 'two.sided' : alternative
  const { meanRanks, statistic: test, df, p, pooled } = rankSummary(samples, paired)
  if (omnibus && !Number.isFinite(test)) throw new Error('秩没有变异，无法检验组间差异')
  const compare = rankComparison(paired, direction)
  const stats = []
  for (let i = 0; i < samples.length - 1; i++)
    for (let j = i + 1; j < samples.length; j++) {
      stats.push({ i, j, ...compare(samples[i], samples[j], pooled) })
      await pause()
    }
  signal.throwIfAborted()
  if (!omnibus && !Number.isFinite(stats[0].p))
    throw new Error(paired ? '所有配对差值均为零，无法检验' : '所有数值相同，无法检验')
  const adjusted = omnibus
    ? adjust(
        stats.map((row) => row.p),
        correction,
      )
    : []
  const names = labels.map(reportLabel)
  const title = {
    mann: 'Mann–Whitney U 检验',
    wilcoxon: 'Wilcoxon 符号秩检验',
    kruskal: 'Kruskal–Wallis H 检验',
    friedman: 'Friedman 检验',
  }[kind]
  const parts = [
    `## ${title}`,
    sampleSize(n, rows.length) +
      (paired
        ? '按同一行配对，秩均值在每名被试内计算。'
        : `比较“${reportLabel(value ?? '')}”在“${reportLabel(group ?? '')}”各组的分布，秩均值按全样本计算。`),
    table(
      ['组别或测量', 'n', '中位数', 'Q1', 'Q3', '秩均值'],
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
      : `秩 ε² = ${stat(test / (n - 1))}`
    parts.push(
      `${paired ? 'χ²' : 'H'}(${df}) = ${stat(test)}，p = ${probability(p)}，${effect}。已校正并列秩。`,
      `### 两两比较 · ${adjustmentLabels[correction]} 校正`,
    )
  }
  parts.push(
    `${paired ? '配对 Wilcoxon 符号秩检验按 A − B 计算，差值保留 12 位有效数字，去除零差后按绝对值取秩。V 为正秩和。' : 'Mann–Whitney U 按第一组 A 计算。'}${rankDirections()[direction]}检验。并列值取平均秩，表中列出参与并列的观测数。秩二列相关 r 为正表示 A 倾向于较大。`,
    table(
      [
        'A',
        'B',
        paired ? 'V' : 'U',
        'p',
        ...(omnibus ? ['校正 p'] : []),
        '秩二列 r',
        ...(paired ? ['零差数'] : []),
        '并列数',
        '方法',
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
        Number.isFinite(raw) ? (exact ? '精确' : '正态近似') : '—',
      ]),
    ),
    `${paired ? '非零差值数' : '两组样本量分别'}小于 50 时使用精确分布，否则使用含连续性校正的正态近似。无有效差异的比较用“—”标记。`,
  )
  return parts.join('\n\n')
}
