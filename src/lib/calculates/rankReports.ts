import type { DataRow } from '../../types'
import { median, quantile } from '../statistics/base'
import type { Alternative } from '../statistics/ttest/inference'
import { adjustments, adjustmentLabels, rankDirections } from './analysisOptions'
import { probability, sampleSize, stat, table } from './analysisResult'
import { checkPairCount, completeRows, encodeGroups, numericColumns } from './groups'
import script from './r/rank.R?raw'
import { runR } from './r/runtime'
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
  const paired = kind === 'wilcoxon' || kind === 'friedman'
  const omnibus = kind === 'kruskal' || kind === 'friedman'
  const { value, group, variables = [], alternative = 'two.sided', correction = 'holm' } = options
  let columns: number[][], labels: string[], samples: number[][], n: number
  if (paired) {
    if (omnibus ? variables.length < 3 : variables.length !== 2)
      throw new Error(omnibus ? '请选择至少三个配对测量列' : '请按顺序选择两个配对测量列')
    checkPairCount(variables.length)
    const valid = completeRows(rows, variables)
    if (valid.length < 2) throw new Error('至少需要两对完整记录')
    columns = numericColumns(valid, variables)
    samples = columns
    labels = variables
    n = valid.length
  } else {
    if (!value || !group) throw new Error('请选择数值变量和分组变量')
    const valid = completeRows(rows, [value], [group])
    const groups = encodeGroups(valid, group)
    if (omnibus ? groups.labels.length < 3 : groups.labels.length !== 2)
      throw new Error(omnibus ? '需要至少三个有效组别' : '需要恰好两个有效组别')
    labels = groups.labels
    checkPairCount(labels.length)
    const [values] = numericColumns(valid, [value])
    columns = [values, groups.codes]
    samples = labels.map(() => [])
    values.forEach((v, i) => samples[groups.codes[i]].push(v))
    n = valid.length
  }
  const direction = omnibus ? 'two.sided' : alternative
  const result = await runR(
    {
      script,
      columns,
      params: { paired, omnibus, direction, correction },
      failure: '秩检验失败，请检查有效样本量和数据变异',
    },
    signal,
  )
  const names = labels.map(reportLabel)
  const meanRanks = result.row('ranks')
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
      samples.map((s, i) => [
        names[i],
        s.length,
        stat(median(s)),
        stat(quantile(s, 0.25)),
        stat(quantile(s, 0.75)),
        stat(meanRanks[i]),
      ]),
    ),
  ]
  if (omnibus) {
    const [test, df, p] = result.row('main')
    if (!Number.isFinite(test)) throw new Error('秩没有变异，无法检验组间差异')
    const effect = paired
      ? `Kendall’s W = ${stat(test / (n * df))}`
      : `秩 ε² = ${stat(test / (n - 1))}`
    parts.push(
      `${paired ? 'χ²' : 'H'}(${df}) = ${stat(test)}，p = ${probability(p)}，${effect}。已校正并列秩。`,
      `### 两两比较 · ${adjustmentLabels[correction]} 校正`,
    )
  }
  const stats = result.matrix('comparisons')
  if (!omnibus && !Number.isFinite(stats[0][3]))
    throw new Error(paired ? '所有配对差值均为零，无法检验' : '所有数值相同，无法检验')
  parts.push(
    `${paired ? '配对 Wilcoxon 符号秩检验按 A − B 计算，差值保留 12 位有效数字，去除零差后按绝对值取秩。V 为正秩和。' : 'Mann–Whitney U 按第一组 A 计算。'}${rankDirections[direction]}检验。并列值取平均秩，表中列出参与并列的观测数。秩二列相关 r 为正表示 A 倾向于较大。`,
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
      stats.map(([i, j, u, p, r, zero, tied, exact, adjusted]) => [
        names[i - 1],
        names[j - 1],
        stat(u),
        probability(p),
        ...(omnibus ? [probability(adjusted)] : []),
        stat(r),
        ...(paired ? [zero] : []),
        tied,
        Number.isFinite(p) ? (exact ? '精确' : '正态近似') : '—',
      ]),
    ),
    `使用 webR 的 stats 包。${paired ? '非零差值数' : '两组样本量分别'}小于 50 时使用精确分布，否则使用含连续性校正的正态近似。无有效差异的比较用“—”标记。`,
  )
  return parts.join('\n\n')
}
