import { OneWayAnova, PeerAnova } from 'psychpen/anova'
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
import { markBonferroniP, markS, proportionLabel } from '../utils'
import {
  metricLabels,
  type DescriptionOptions,
  type metricKeys,
  type OneWayAnovaOptions,
  type PeerAnovaOptions,
} from './analysisOptions'
import { sampleSize } from './analysisResult'
import { anovaIntervals } from './effectIntervals'
import { checkPairCount, numericColumns, splitGroups } from './groups'
import { oneWayContrastTables } from './oneWayContrasts'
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
    return key === 'count' || key === 'unique' ? (value ?? 0) : pub.value(value, tx('(无)', '—'))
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
      rows.map((row) => row[name]).filter((v): v is number => Number.isFinite(v)),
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
      '按“{0}”分组，以组别和“{1}”均有效的记录为准。',
      '“{1}” grouped by “{0}”. Both values must be present.',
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
  const counts = samples.map((sample) => sample.length)
  if (!statistic.includes('count'))
    notes.push(
      tx(
        '按表中行序，有效数分别为 {0}。',
        'Valid counts in row order: {0}.',
        counts.join(tx('、', ', ')),
      ),
    )
  if (statistic.includes('ci'))
    notes.push(
      tx(
        '均值的置信区间按 t 分布逐项计算，未作多重校正。',
        'Mean intervals are pointwise and use the t distribution.',
      ),
    )
  if (
    counts.some((n) => n < 2) &&
    statistic.some((key) => ['std', 'variance', 'ci', 'se', 'cv'].includes(key))
  )
    notes.push(
      tx(
        '有效数不足 2 时，无法估计样本标准差及依赖它的统计量。',
        'Statistics based on the sample SD need at least two observations.',
      ),
    )
  if (
    (statistic.includes('skewness') || statistic.includes('excess')) &&
    samples.some((sample) => sample.length && sample.every((x) => x === sample[0]))
  )
    notes.push(
      tx(
        '常数列的偏度和超额峰度无定义。',
        'Skewness and excess kurtosis are undefined for constant values.',
      ),
    )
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
    counts,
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

export { pearsonAnalysis } from './runCorrelation'

export function oneWayAnovaReport(rows: DataRow[], options: OneWayAnovaOptions) {
  return buildOneWayAnova(oneWayInput(rows, options)).report
}

export function oneWayInput(rows: DataRow[], options: OneWayAnovaOptions) {
  const { value, group } = options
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
  return { groups, data, options, total: rows.length }
}

export function buildOneWayAnova({ groups, data, options, total }: ReturnType<typeof oneWayInput>) {
  const { value, group, method } = options
  // Numeric codes preserve the sign of contrasts when the model sorts the groups.
  const codes = data.flatMap((sample, i) => sample.map(() => i))
  const model = new OneWayAnova(data.flat(), codes)
  const contrasts = oneWayContrastTables(model, groups, options)
  return anovaReport(
    model,
    tx(
      '按“{0}”分组，比较“{1}”的组间差异',
      'Compare “{1}” across levels of “{0}”',
      reportLabel(group),
      reportLabel(value),
    ),
    method,
    total,
    groups,
    contrasts,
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
  const { report, tables } = anovaReport(
    model,
    tx('配对变量为{0}', 'Paired measures: {0}', names),
    method,
    rows.length,
  )
  return { model, report, tables }
}

function anovaReport(
  m: OneWayAnova | PeerAnova,
  subject: string,
  method: OneWayAnovaOptions['method'],
  total: number,
  groups?: string[],
  contrasts: pub.ResultTable[] = [],
) {
  const { tables, table } = pub.createTables()
  const groupLabel = (key: string | number) => (groups ? groups[Number(key)] : String(key))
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
  const df2 = repeated ? m.dfError : m.dfW
  const details: [string, number, number, number][] = [
    [tx('总和 (T)', 'Total (T)'), m.dfT, m.SSt, m.MSt],
    [
      repeated ? tx('条件间', 'Between conditions') : tx('组间 (B)', 'Between groups (B)'),
      m.dfB,
      m.SSb,
      m.MSb,
    ],
    [
      repeated ? tx('条件内', 'Within conditions') : tx('组内 (W)', 'Within groups (W)'),
      m.dfW,
      m.SSw,
      m.MSw,
    ],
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
      '均值差为 A 减 B。Cohen’s <i>d</i> 和事后检验使用{0}（<i>df</i> = {1}）。',
      'Mean difference = A − B. Cohen’s <i>d</i> and post hoc tests use {0} (<i>df</i> = {1}).',
      repeated
        ? tx('误差均方 MS<sub>error</sub>', 'MS<sub>error</sub>')
        : tx('组内均方 MS<sub>within</sub>', 'MS<sub>within</sub>'),
      df2,
    ),
  ]
  const headers = [
    repeated ? tx('条件 A', 'Condition A') : tx('组 A', 'Group A'),
    repeated ? tx('条件 B', 'Condition B') : tx('组 B', 'Group B'),
    tx('均值差异', 'Mean difference'),
    "Cohen's d",
  ]
  if (scheffe) {
    headers.push('Scheffé F', 'Scheffé p')
    notes.push(
      tx(
        'Scheffé 校正涵盖所有线性对比，<i>F</i> 的自由度为 ({0}, {1})。',
        'Scheffé adjustment covers all linear contrasts, <i>F</i>({0}, {1}).',
        m.dfB,
        df2,
      ),
    )
  }
  if (bonferroni) {
    headers.push('Bonferroni t', 'Bonferroni p')
    notes.push(
      tx(
        'Bonferroni 列报告 <i>t</i> 的绝对值和原始双侧 <i>p</i> 值，低于 α = .05 / {1} ≈ {0} 时加粗。',
        'Bonferroni columns show absolute <i>t</i> and raw two-sided <i>p</i> values. Bold values fall below α = .05 / {1} ≈ {0}.',
        proportionLabel(Number(bonferroni[0].sig.toPrecision(5))),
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
    notes.push(tx('Tukey 校正涵盖所有两两比较。', 'Tukey adjustment covers all pairs.'))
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
    const cells = [groupLabel(groupA), groupLabel(groupB), pub.value(diff), pub.value(d)]
    if (scheffe) cells.push(pub.value(scheffe[i].f), pub.probability(scheffe[i].p))
    if (bonferroni)
      cells.push(
        pub.value(bonferroni[i].t),
        pub.formatted(bonferroni[i].p, markBonferroniP(bonferroni[i].p, bonferroni[i].sig)),
      )
    if (tukey) {
      cells.push(pub.value(tukey[i].q), pub.probability(tukey[i].p))
      if (kramer) cells.push(pub.value(tukey[i].HSD))
    }
    return cells
  })

  const ci = repeated ? undefined : anovaIntervals(m.f, m.dfB, m.dfW, m.n)
  const results = table(
    title,
    [
      repeated ? tx('被试数', 'Participants') : tx('样本量', 'Sample size'),
      tx('水平数', 'Levels'),
      tx('自由度 (分子/分母)', 'df (numerator/denominator)'),
      'F',
      'p',
      'η²',
      repeated ? 'η²ₚ' : tx('η² 95% CI', '95% CI for η²'),
      "Cohen's f",
      ...(repeated ? [] : [tx('f 95% CI', '95% CI for f')]),
    ],
    [
      [
        m.n,
        m.k,
        pub.compound(
          [m.dfB, df2],
          [tx('分子', 'Numerator'), tx('分母', 'Denominator')],
          m.dfB + ' / ' + df2,
        ),
        pub.value(m.f),
        pub.probability(m.p),
        pub.bounded(m.r2),
        repeated ? pub.bounded(m.r2adj) : ci?.eta2 ? pub.boundedCI(...ci.eta2) : '—',
        pub.value(m.cohenF),
        ...(repeated ? [] : [ci?.f ? pub.bounds(...ci.f, false) : '—']),
      ],
    ],
  )
  const note = !ci
    ? ''
    : ci.eta2 && ci.f
      ? tx(
          'η² 和 <i>f</i> 的区间按固定效应模型计算。',
          'Intervals for η² and <i>f</i> assume a fixed-effects model.',
        )
      : tx(
          '无法估计 η² 和 <i>f</i> 的置信区间。',
          'Intervals for η² and <i>f</i> could not be estimated.',
        )

  tables.push(...contrasts)
  const summary = [
    results,
    note,
    ...contrasts.flatMap((t) => ['### ' + t.title, pub.tableMarkdown(t), ...(t.notes ?? [])]),
  ]
    .filter(Boolean)
    .join('\n\n')

  const decomposition = tx('方差分解', 'Variance decomposition')
  const byGroup = repeated
    ? tx('条件描述统计', 'Descriptive statistics by condition')
    : tx('分组描述统计', 'Descriptive statistics by group')
  const comparisons = repeated
    ? tx('条件间差异', 'Differences between conditions')
    : tx('组间差异', 'Group differences')
  const report = `
## ${title}

${sampleSize(m.n, total) + tx('{0}。α = .05。', '{0}. α = .05.', subject)}

${summary}

### ${decomposition}

${table(
  decomposition,
  [
    tx('变异来源', 'Source'),
    tx('自由度 (df)', 'df'),
    tx('平方和 (SS)', 'SS'),
    tx('均方 (MS)', 'MS'),
  ],
  details.map(([label, df, ss, ms]) => [label, df, pub.value(ss), pub.value(ms)]),
)}

### ${byGroup}

${table(
  byGroup,
  [
    repeated ? tx('条件', 'Condition') : tx('组别', 'Group'),
    tx('计数', 'Count'),
    tx('均值', 'Mean'),
    tx('标准差', 'Standard deviation'),
    tx('总和', 'Sum'),
  ],
  m.groups.map((name, i) => [
    groupLabel(name),
    m.values[i].length,
    pub.value(m.groupsMean[i]),
    pub.value(std(m.values[i], true, m.groupsMean[i]), tx('(无)', '—')),
    pub.value(m.groupsSum[i]),
  ]),
)}

${m.values.some((v) => v.length < 2) ? tx('单条记录的组无法估计标准差。', 'A group with one observation has no sample SD.') : ''}

### ${comparisons}

${notes.join(' ')}

${table(comparisons, headers, differences)}
`
  return { report, tables }
}
