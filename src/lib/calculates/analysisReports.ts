import { OneWayAnova, PeerAnova } from 'psychpen/anova'
import { PearsonCorrTest, pearsonSample } from 'psychpen/correlation'
import {
  extendedDescriptives,
  max,
  mean,
  min,
  mode,
  quantile,
  range,
  std,
  sum,
  vari,
} from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { markBonferroniP, markP, markS } from '../utils'
import { adjust, correlationCorrections } from './adjust'
import {
  metricLabels,
  type DescriptionOptions,
  type metricKeys,
  type OneWayAnovaOptions,
  type PearsonOptions,
  type PeerAnovaOptions,
} from './analysisOptions'
import { checkPairCount, numericColumns, splitGroups } from './groups'
import { reportLabel } from './reportLabel'

const metrics: Record<(typeof metricKeys)[number], (rows: number[]) => number | undefined> = {
  count: (rows) => rows.length,
  unique: (rows) => new Set(rows).size,
  total: sum,
  mean,
  std: (rows) => (rows.length > 1 ? std(rows) : undefined),
  variance: (rows) => (rows.length > 1 ? vari(rows) : undefined),
  median: (sorted) => quantile(sorted, 0.5, true),
  q1: (sorted) => quantile(sorted, 0.25, true),
  q2: (sorted) => quantile(sorted, 0.5, true),
  q3: (sorted) => quantile(sorted, 0.75, true),
  mode,
  min,
  max,
  range,
}

function describeSample(sample: number[], options: DescriptionOptions) {
  let sorted: number[] | undefined
  let extended: ReturnType<typeof extendedDescriptives> | undefined
  const extra = () =>
    sample.length ? (extended ??= extendedDescriptives(sample, options)) : undefined
  return options.statistic.flatMap<pub.Cell>((key) => {
    switch (key) {
      case 'percentiles':
        return (options.percentiles ?? []).map((_, i) => pub.value(extra()?.percentiles[i]))
      case 'percentileRanks':
        return (options.scores ?? []).map((_, i) => pub.value(extra()?.percentileRanks[i]))
      case 'ci': {
        const ci = extra()?.ci
        return ci ? pub.bounds(...ci, false) : '—'
      }
      case 'se':
      case 'iqr':
      case 'cv':
      case 'mad':
      case 'skewness':
      case 'excess':
        return pub.value(extra()?.[key])
    }
    const values =
      key === 'median' || key === 'q1' || key === 'q2' || key === 'q3'
        ? (sorted ??= sample.toSorted((a, b) => a - b))
        : sample
    const value = values.length ? metrics[key](values) : undefined
    return key === 'count' || key === 'unique'
      ? (value ?? 0)
      : pub.value(value, undefined, tx('(无)', '—'))
  })
}

export function descriptionAnalysis(rows: DataRow[], options: DescriptionOptions) {
  const { type, variable, group, variables, statistic } = options
  if (!statistic.length) throw new Error(tx('请选择描述统计量', 'Select statistics'))
  if (new Set(statistic).size !== statistic.length)
    throw new Error(tx('描述统计量有重复', 'Select each statistic once.'))
  const { percentiles = [], scores = [], alpha = 0.05 } = options
  if (statistic.includes('percentiles') && !percentiles.length)
    throw new Error(tx('请指定百分位（0 到 100）', 'Specify percentile levels from 0 to 100.'))
  if (statistic.includes('percentileRanks') && !scores.length)
    throw new Error(tx('请指定计算百分等级的原始分数', 'Enter scores for percentile ranks.'))
  const names = metricLabels()
  const headers = statistic.flatMap((key) => {
    if (key === 'percentiles') return percentiles.map((p) => 'P' + p)
    if (key === 'percentileRanks')
      return scores.map((score) => tx('≤ {0} 的比例 (%)', 'Percent ≤ {0}', score))
    if (key === 'ci')
      return tx(
        '均值 {0}% 置信区间',
        '{0}% CI for mean',
        Number(((1 - alpha) * 100).toPrecision(12)),
      )
    return names[key]
  })
  let summary: string
  let labels: string[]
  let samples: number[][]
  if (type === 'peer') {
    if (!variables?.length) throw new Error(tx('请选择变量', 'Select variables'))
    if (new Set(variables).size !== variables.length)
      throw new Error(tx('变量有重复', 'Select each variable once.'))
    labels = variables
    samples = labels.map((name) =>
      rows.map((row) => row[name]).filter((v) => typeof v === 'number'),
    )
    summary = tx(
      '各变量分别使用自身的有效数值记录。',
      'Each variable uses its own valid observations.',
    )
  } else {
    if (!variable || !group)
      throw new Error(
        tx('请选择数据变量和分组变量', 'Select a numeric variable and a grouping variable.'),
      )
    if (variable === group)
      throw new Error(
        tx(
          '请选择不同的数据变量和分组变量',
          'Choose different columns for the data and grouping variables.',
        ),
      )
    const grouped = splitGroups(rows, variable, group)
    labels = grouped.groups
    samples = grouped.data
    summary = tx(
      '按“{0}”分组，对“{1}”进行描述统计。',
      '“{1}” grouped by “{0}”.',
      reportLabel(group),
      reportLabel(variable),
    )
  }
  const notes = statistic.includes('mode')
    ? [
        tx(
          '多个观测均只出现一次时没有众数。并列时显示最小的众数。',
          'If all values are unique, there is no mode. Ties show the smallest mode.',
        ),
      ]
    : []
  if (statistic.includes('cv'))
    notes.push(
      tx(
        '变异系数为样本标准差除以均值，适用于有实际零点且均值为正的数据。',
        'CV divides the sample SD by the mean. Use it for ratio scales with a positive mean.',
      ),
    )
  if (statistic.includes('mad')) notes.push(tx('绝对离差中位数未作缩放。', 'MAD is unscaled.'))
  const result: pub.ResultTable = {
    id: 'summary',
    title: tx('描述统计结果', 'Descriptive statistics'),
    headers: [type === 'peer' ? tx('变量', 'Variable') : tx('组别', 'Group'), ...headers],
    rows: samples.map((sample, i) => [labels[i], ...describeSample(sample, options)]),
    sample:
      type === 'peer'
        ? summary
        : tx(
            '按“{0}”分组，对“{1}”进行描述统计，要求组别和数值都有效。',
            '“{1}” grouped by “{0}”. Both values must be present.',
            group,
            variable,
          ),
    counts: samples.map((s) => s.length),
    notes,
  }
  const report = `
## ${tx('描述统计', 'Descriptive statistics')}

${summary}

${pub.tableMarkdown(result)}

${notes.join('\n')}
`
  return { report, tables: [result] }
}

export function pearsonAnalysis(
  rows: DataRow[],
  { variable, alpha, correction = 'none' }: PearsonOptions,
) {
  if (variable.length < 2 || new Set(variable).size !== variable.length) {
    throw new Error(tx('请选择至少两个互不重复的变量', 'Select at least two distinct variables.'))
  }
  if (!(alpha > 0 && alpha < 1))
    throw new Error(
      tx('显著性水平须大于 0 且小于 1', 'The significance level must lie strictly between 0 and 1'),
    )
  checkPairCount(variable.length)
  const samples = numericColumns(rows, variable).map(pearsonSample)
  const names = variable.map(reportLabel)
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  const matrix: pub.Cell[][] = names.map(() => names.map(() => '-'))
  const corrected = correction !== 'none'
  for (let i = 0; i < names.length - 1; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const { r, r2, ci, t, p, df } = new PearsonCorrTest(samples[i], samples[j], alpha)
      ps.push(p)
      matrix[i][j] = matrix[j][i] = pub.value(r, corrected ? undefined : p)
      pairs.push([
        variable[i],
        variable[j],
        matrix[i][j],
        pub.value(r2, p),
        ci ? pub.bounds(ci[0], ci[1], false) : tx('需至少四对', 'At least four pairs required'),
        pub.value(t, p),
        pub.probability(p),
        df,
      ])
    }
  }
  if (corrected) adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  const confidence = Number(((1 - alpha) * 100).toPrecision(12))
  const sample = {
    n: samples[0].values.length,
    sample: tx('所有所选变量均有效的记录。', 'Complete cases across all selected variables.'),
    correction: correlationCorrections()[correction],
  }
  const tables: pub.ResultTable[] = [
    {
      id: 'pairs',
      title: tx('Pearson 相关系数检验结果', 'Pearson correlation tests'),
      ...sample,
      confidence,
      headers: [
        tx('变量A', 'Variable A'),
        tx('变量B', 'Variable B'),
        tx('相关系数(r)', 'Pearson r'),
        tx('测定系数(r²)', 'r²'),
        tx('{0}%置信区间', '{0}% CI', confidence),
        't',
        'p',
        tx('自由度', 'Degrees of freedom'),
        ...(corrected ? [sample.correction + ' p'] : []),
      ],
      rows: pairs,
      notes: corrected
        ? [
            tx(
              '最后一列为校正 p，前面各项及区间均未校正。',
              'The last column gives adjusted p values. Confidence intervals are unadjusted.',
            ),
          ]
        : [],
    },
    {
      id: 'matrix',
      title: tx('Pearson 相关系数矩阵', 'Pearson correlation matrix'),
      ...sample,
      headers: ['', ...variable],
      rows: matrix.map((row, i) => [variable[i], ...row]),
      notes: corrected
        ? [
            tx(
              '矩阵仅列出相关系数，校正 p 见逐对检验。',
              'See the pairwise tests for adjusted p values.',
            ),
          ]
        : [],
    },
  ]
  const report = `
## ${tx('Pearson 相关检验', 'Pearson correlation')}

${tx('所有检验共用 {0} 条完整记录，α = {1}。{2}', 'All tests use the same {0} complete cases. α = {1}. {2}', samples[0].values.length, alpha, corrected ? tx('仅最后一列的 p 值经过校正。', 'Only the last column gives adjusted p values.') : '')}

${pub.tableMarkdown(tables[0])}

### ${tx('相关系数矩阵', 'Correlation matrix')}

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}

export function oneWayAnovaReport(rows: DataRow[], { value, group, method }: OneWayAnovaOptions) {
  if (value === group)
    throw new Error(
      tx('因变量和分组变量相同，请另选一列', 'Choose different outcome and grouping variables'),
    )
  const { groups, data } = splitGroups(rows, value, group)
  if (groups.length < 2)
    throw new Error(
      tx('分组变量至少需要两个有效水平', 'The grouping variable needs at least two valid levels.'),
    )
  checkPairCount(groups.length)
  if (data.every((sample) => sample.length === 1))
    throw new Error(
      tx(
        '组内自由度不足，请增加有效观测',
        'Add observations to increase the within-group degrees of freedom.',
      ),
    )
  // Numeric codes preserve the sign of contrasts when the model sorts the groups.
  const codes = data.flatMap((sample, i) => sample.map(() => i))
  const model = new OneWayAnova(data.flat(), codes)
  return anovaReport(
    model,
    tx(
      '按“{0}”分组，比较“{1}”的组间差异',
      'Compare “{1}” across levels of “{0}”',
      reportLabel(group),
      reportLabel(value),
    ),
    method,
    groups,
  )
}

export function peerAnovaReport(rows: DataRow[], options: PeerAnovaOptions) {
  return peerAnovaFit(rows, options).report
}

export function peerAnovaFit(rows: DataRow[], { value, method }: PeerAnovaOptions) {
  if (value.length < 2 || new Set(value).size !== value.length) {
    throw new Error(
      tx('请选择至少两个互不重复的配对变量', 'Select at least two distinct paired variables.'),
    )
  }
  checkPairCount(value.length)
  const samples = numericColumns(rows, value)
  if (samples[0].length < 2)
    throw new Error(
      tx(
        '重复测量方差分析至少需要两名被试的完整记录',
        'Repeated measures ANOVA requires complete data for at least two participants.',
      ),
    )
  const model = new PeerAnova(samples, value)
  const names = value.map((name) => `“${reportLabel(name)}”`).join(tx('、', ', '))
  const report = anovaReport(
    model,
    tx('配对变量为{0}，采用完整记录', 'Paired measures: {0}. Complete cases only', names),
    method,
  )
  return { model, report }
}

function anovaReport(
  m: OneWayAnova | PeerAnova,
  subject: string,
  method: OneWayAnovaOptions['method'],
  groups?: string[],
) {
  const groupLabel = (key: string | number) => reportLabel(groups ? groups[Number(key)] : key)
  const repeated = m instanceof PeerAnova
  const title = repeated
    ? tx('重复测量方差分析', 'Repeated measures ANOVA')
    : tx('单因素方差分析', 'One-way ANOVA')
  const error = repeated ? m.MSerror : m.MSw
  if (!(error > 0) || !Number.isFinite(m.f))
    throw new Error(
      tx(
        '误差均方为零或缺失，请检查组内变异',
        'The error mean square is zero or missing. Check within-group variation.',
      ),
    )
  const details = [
    [tx('总和 (T)', 'Total (T)'), m.dfT, m.SSt, m.MSt],
    [tx('组间 (B)', 'Between groups (B)'), m.dfB, m.SSb, m.MSb],
    [tx('组内 (W)', 'Within groups (W)'), m.dfW, m.SSw, m.MSw],
  ]
  if (repeated)
    details.push(
      [tx('被试间 (Subj)', 'Between subjects'), m.dfSubj, m.SSsubj, m.MSsubj],
      [tx('误差 (Error)', 'Error'), m.dfError, m.SSerror, m.MSerror],
    )

  const scheffe = method?.includes('Scheffe') ? m.scheffe() : undefined
  const bonferroni = method?.includes('Bonferroni') ? m.bonferroni() : undefined
  const tukey = method?.includes('Tukey') ? m.tukey() : undefined
  const notes = [
    tx(
      "均值差异按组 A 减组 B 计算。Cohen's d 及所选事后检验使用 {0}。",
      'Mean difference = A − B. Cohen’s d and the selected post hoc tests use {0}.',
      repeated
        ? tx('误差均方 MS<sub>error</sub>', 'MS<sub>error</sub>')
        : tx('组内均方 MS<sub>within</sub>', 'MS<sub>within</sub>'),
    ),
  ]
  const headers = [
    tx('组A', 'Group A'),
    tx('组B', 'Group B'),
    tx('均值差异', 'Mean difference'),
    "Cohen's d",
  ]
  if (scheffe) {
    headers.push('Scheffe F', 'Scheffe p')
  }
  if (bonferroni) {
    headers.push('Bonferroni t', 'Bonferroni p')
    notes.push(
      tx(
        'Bonferroni 列报告原始双尾 p 值，校正后的显著性水平为 {0}（0.05 除以 {1} 次比较）。',
        'Bonferroni columns show raw two-tailed p values. Adjusted α = {0} (0.05 over {1} comparisons).',
        Number(bonferroni[0].sig.toPrecision(5)),
        bonferroni.length,
      ),
    )
  }
  const kramer = tukey && m instanceof OneWayAnova && new Set(m.groupsCount).size > 1
  if (tukey) {
    if (tukey.some(({ p, HSD }) => !Number.isFinite(p) || !Number.isFinite(HSD))) {
      throw new Error(
        tx(
          '无法计算 Tukey 事后检验，请增加有效样本量或取消此项检验',
          'Tukey’s test needs more observations. Add cases or deselect the test.',
        ),
      )
    }
    headers.push('Tukey q', 'Tukey p')
    if (kramer) {
      notes.push(
        tx(
          'Tukey–Kramer 按每对组别的实际样本量计算临界差和校正 p。',
          'Tukey–Kramer uses each pair’s sample sizes to compute the critical difference and adjusted p value.',
        ),
      )
      headers.push(tx('临界差', 'Critical difference'))
    } else
      notes.push(tx("Tukey's HSD 检验的临界差为 {0}。", 'Tukey’s HSD = {0}.', markS(tukey[0].HSD)))
  }
  // Effect sizes and post hoc tests share the same upper-triangle pair order.
  const differences = m.cohenD.map(({ groupA, groupB, diff, d }, i) => {
    const cells = [groupLabel(groupA), groupLabel(groupB), markS(diff), markS(d)]
    if (scheffe) cells.push(markS(scheffe[i].f, scheffe[i].p), markP(scheffe[i].p))
    if (bonferroni)
      cells.push(markS(bonferroni[i].t), markBonferroniP(bonferroni[i].p, bonferroni[i].sig))
    if (tukey) {
      cells.push(markS(tukey[i].q, tukey[i].p), markP(tukey[i].p))
      if (kramer) cells.push(markS(tukey[i].HSD))
    }
    return `| ${cells.join(' | ')} |`
  })

  return `
## ${title}

${tx('{0}。α = 0.05。', '{0}. α = 0.05.', subject)}

| ${repeated ? tx('被试数', 'Participants') : tx('样本量', 'Sample size')} | ${tx('水平数', 'Levels')} | ${tx('自由度 (组间/{0})', 'df (between/{0})', repeated ? tx('误差', 'Error') : tx('组内', 'Within'))} | F | p | η² |${repeated ? ' η²<sub>p</sub> |' : ''} Cohen's f |
| :---: | :---: | :---: | :---: | :---: | :---: |${repeated ? ' :---: |' : ''} :---: |
| ${m.n} | ${m.k} | ${m.dfB} / ${repeated ? m.dfError : m.dfW} | ${markS(m.f, m.p)} | ${markP(m.p)} | ${markS(m.r2)} |${repeated ? ` ${markS(m.r2adj)} |` : ''} ${markS(m.cohenF)} |

### ${tx('方差分解', 'Variance decomposition')}

| ${tx('误差项', 'Source')} | ${tx('自由度 (df)', 'df')} | ${tx('平方和 (SS)', 'SS')} | ${tx('均方 (MS)', 'MS')} |
| :---: | :---: | :---: | :---: |
${details.map(([label, df, ss, ms]) => `| ${label} | ${df} | ${markS(ss)} | ${markS(ms)} |`).join('\n')}

### ${tx('分组描述统计', 'Descriptive statistics by group')}

| ${tx('组别', 'Group')} | ${tx('计数', 'Count')} | ${tx('均值', 'Mean')} | ${tx('标准差', 'Standard deviation')} | ${tx('总和', 'Sum')} |
| :---: | :---: | :---: | :---: | :---: |
${m.groups.map((name, i) => `| ${groupLabel(name)} | ${m.values[i].length} | ${markS(m.groupsMean[i])} | ${markS(std(m.values[i], true, m.groupsMean[i]))} | ${markS(m.groupsSum[i])} |`).join('\n')}

### ${tx('组间差异', 'Group differences')}

${notes.join(' ')}

| ${headers.join(' | ')} |
| ${headers.map(() => ':---:').join(' | ')} |
${differences.join('\n')}
`
}
