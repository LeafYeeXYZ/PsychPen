import { factorial } from 'psychpen/anova'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import { createTables, formatted, bounded, probability, value as stat } from '../publication/table'
import { inlineP, markBounded } from '../utils'
import { adjust } from './adjust'
import { adjustmentLabels } from './analysisOptions'
import { sampleSize, stat as displayStat, type ReportChart } from './analysisResult'
import { partialEtaInterval, partialEtaNote } from './effectIntervals'
import { calculationBreaks, completeRows, encodeGroups } from './groups'
import type { Adjustment } from './rankReports'
import { reportLabel } from './reportLabel'

export type FactorialOptions = {
  factorA: string
  factorB: string
  value: string
  correction: Adjustment
}
export type MixedOptions = { group: string; variables: string[]; correction: Adjustment }

// Keep displayed means and differences consistent with the plot. Copy the original numbers.
const reportValue = (value: number) => Number(value.toPrecision(16))

export async function factorialReport(
  rows: DataRow[],
  options: FactorialOptions | MixedOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const pause = calculationBreaks(signal)
  const mixed = 'variables' in options
  const { correction } = options
  const factorA = mixed ? options.group : options.factorA
  const factorB = mixed ? tx('测量时间', 'Time') : options.factorB
  const variables = mixed ? options.variables : [options.value]
  if (mixed && variables.length < 2)
    throw new Error(
      tx(
        '请按测量顺序选择至少两个数值列',
        'Select at least two numeric columns in measurement order.',
      ),
    )
  const valid = completeRows(rows, variables, mixed ? [factorA] : [factorA, factorB])
  const a = encodeGroups(valid, factorA),
    b = mixed ? { labels: variables, codes: [] } : encodeGroups(valid, factorB)
  const k = a.labels.length,
    m = b.labels.length
  if ((k * m * (k + m - 2)) / 2 > 10000)
    throw new Error(
      tx(
        '两两比较超过 10000 对，请减少分组水平或测量次数',
        'Over 10,000 pairs. Reduce the number of group levels or measurements.',
      ),
    )
  const cells = a.labels.map(() => b.labels.map(() => Array<number>()))
  for (let i = 0; i < valid.length; i++) {
    const cell = cells[a.codes[i]]
    if (mixed) {
      for (let j = 0; j < m; j++) cell[j].push(numericValue(valid[i][variables[j]]))
    } else cell[b.codes[i]].push(numericValue(valid[i][options.value]))
    if ((i + 1) % 8192 === 0) await pause()
  }
  if (mixed && cells.some((row) => row[0].length < 2))
    throw new Error(
      tx(
        '混合设计每组至少需要两名具有完整测量的被试',
        'Each group in a mixed design needs complete data for at least two participants.',
      ),
    )
  if (!mixed && cells.some((row) => row.some((v) => !v.length)))
    throw new Error(
      tx(
        '两因素设计中存在空单元格，无法估计完整交互模型',
        'An empty cell prevents estimation of the full two-way interaction.',
      ),
    )
  if (!mixed && valid.length <= k * m)
    throw new Error(
      tx(
        '残差自由度不足，请增加每个组合的观测数',
        'Add observations to each cell to increase residual degrees of freedom.',
      ),
    )
  const {
    counts,
    means: rawMeans,
    deviations,
    main,
    simple,
    sphericity,
  } = await factorial(cells, mixed, pause, numericValue(valid[0][variables[0]]))
  const means = rawMeans.map((row) => row.map(reportValue))
  const namesA = a.labels,
    namesB = b.labels
  const x = factorA,
    w = factorB
  const gg = mixed && m > 2
  const header = [
    tx('效应', 'Effect'),
    'SS',
    'df₁',
    'df₂',
    tx('误差 MS', 'Error MS'),
    'F',
    'p',
    tx('偏 η²', 'Partial η²'),
    ...(mixed ? [] : ['95% CI']),
    ...(gg ? ['ε', 'GG df₁', 'GG df₂', 'GG p'] : []),
  ]
  function describe(
    label: string,
    {
      ss,
      df1: d1,
      df2: d2,
      mse,
      f,
      p,
      eta,
      epsilon: eps,
      corrected: adjusted,
    }: (typeof main)[number],
    within: boolean,
  ) {
    const corrected = within
      ? [bounded(eps), stat(d1 * eps), stat(d2 * eps), probability(adjusted)]
      : ['—', '—', '—', '—']
    return [
      label,
      stat(ss),
      d1,
      d2,
      stat(mse),
      stat(f),
      probability(p),
      bounded(eta),
      ...(mixed ? [] : [partialEtaInterval({ f, df1: d1, df2: d2 }, valid.length)]),
      ...(gg ? corrected : []),
    ]
  }
  const { tables, table } = createTables()
  const summariesTitle = tx('各组合的描述统计', 'Descriptive statistics by cell')
  const mainTitle = tx('主效应与交互效应', 'Main effects and interactions')
  const parts = [
    tx(
      '## {0}方差分析',
      '## {0} ANOVA',
      mixed ? tx('混合设计', 'Mixed-design') : tx('两因素被试间', 'Two-way between-subjects'),
    ),
    sampleSize(valid.length, rows.length) +
      (mixed
        ? tx(
            '组间因素为“{0}”，组内因素按所选列顺序排列，每行代表一名被试。',
            'Between-subjects factor: “{0}”. Columns follow the selected within-subjects order. Each row is one participant.',
            reportLabel(x),
          )
        : tx(
            '因变量为“{0}”，两个因素分别为“{1}”和“{2}”。',
            'Outcome: “{0}”. Factors: “{1}” and “{2}”.',
            reportLabel(options.value),
            reportLabel(x),
            reportLabel(w),
          )),
    '### ' + summariesTitle,
    table(
      summariesTitle,
      [x, w, 'n', tx('均值', 'Mean'), tx('标准差', 'Standard deviation')],
      namesA.flatMap((av, i) =>
        namesB.map((bv, j) => [
          av,
          bv,
          counts[i][j],
          formatted(rawMeans[i][j], displayStat(means[i][j])),
          stat(deviations[i][j]),
        ]),
      ),
    ),
    '### ' + mainTitle,
    tx(
      '使用 III 型平方和。组样本量不等时，主效应按另一因素各水平等权的边际均值检验。',
      'Type III sums of squares. For unequal cell sizes, main effects use marginal means weighted equally across levels of the other factor.',
    ),
    ...(mixed ? [] : [partialEtaNote()]),
    table(
      mainTitle,
      header,
      main.map((row, i) => describe([x, w, x + ' × ' + w][i], row, i > 0)),
    ),
  ]
  if (
    main.some((v) => !Number.isFinite(v.f)) ||
    simple.some(
      ({ test, pairs }) =>
        !Number.isFinite(test.f) || pairs.some((pair) => !Number.isFinite(pair.t)),
    )
  )
    parts.push(
      tx(
        '> 部分效应或比较的误差项缺少变异，无法检验，不计入多重校正。',
        '> Effects or comparisons with zero error variance are excluded from testing and adjustment.',
      ),
    )
  if (sphericity) {
    const { w: test, p, gg: eps } = sphericity
    parts.push(
      Number.isFinite(p)
        ? tx(
            'Mauchly 球形性检验 <i>W</i> = {0}，{1}。',
            'Mauchly’s <i>W</i> = {0}, {1}.',
            markBounded(test),
            inlineP(p),
          )
        : tx(
            '> 样本量不足或协方差矩阵奇异，无法可靠检验球形性。',
            '> Small sample size or singular covariance prevents a reliable sphericity test.',
          ),
    )
    if (Number.isFinite(eps))
      parts.push(
        tx(
          'Greenhouse–Geisser ε = {0}。若球形性不成立，请参考 GG 校正后的自由度和 p 值。',
          'Greenhouse–Geisser ε = {0}. Use the GG-adjusted degrees of freedom and p values if sphericity fails.',
          markBounded(eps),
        ),
      )
  }
  const adjusted = adjust(
    simple.map(({ test }) => test.corrected),
    correction,
    'valid',
  )
  const comparisons = []
  for (const [level, { pairs }] of simple.entries()) {
    const atA = level < k
    const names = atA ? namesB : namesA
    const fixed = atA ? `${x} = ${namesA[level]}` : `${w} = ${namesB[level - k]}`
    const values = adjust(
      pairs.map(({ p }) => p),
      correction,
      'valid',
    )
    for (const [index, { i, j, diff, se, df, t, p }] of pairs.entries()) {
      comparisons.push([
        fixed,
        names[i],
        names[j],
        formatted(diff, displayStat(reportValue(diff))),
        stat(se),
        df,
        stat(t),
        probability(p),
        probability(values[index]),
      ])
      if (comparisons.length % 256 === 0) await pause()
    }
  }
  signal.throwIfAborted()
  const simpleTitle = tx('简单效应', 'Simple effects')
  const pairsTitle = tx('简单效应的两两比较', 'Pairwise comparisons of simple effects')
  parts.push(
    '### ' + simpleTitle,
    (mixed
      ? tx(
          '各组内分别做重复测量分析，各测量点分别比较组别。',
          'Repeated measures are tested within each group. Groups are compared at each time point. ',
        )
      : tx(
          '各简单效应均使用完整模型的误差均方。',
          'Each simple effect uses the full model’s error mean square. ',
        )) +
      tx(
        '对所有可检验的简单效应一起做 {0} 校正。{1}',
        '{0} adjustment across all estimable simple effects.{1}',
        adjustmentLabels[correction],
        gg
          ? tx(
              '组内检验在多重校正前先校正球形性。',
              ' Within-subjects tests adjust for sphericity first.',
            )
          : '',
      ),
    table(
      simpleTitle,
      [...header, tx('校正 p', 'Adjusted p')],
      simple.map(({ test }, i) => [
        ...describe(
          i < k
            ? tx('{0} = {1} 时的 {2}', '{2} at {0} = {1}', x, namesA[i], w)
            : tx('{0} = {1} 时的 {2}', '{2} at {0} = {1}', w, namesB[i - k], x),
          test,
          i < k,
        ),
        probability(adjusted[i]),
      ]),
    ),
    '### ' + pairsTitle,
    tx(
      '差值为第一项减第二项。每个固定水平内的可检验组对分别作 {0} 校正。{1}',
      'Differences are first minus second. {0} adjustment across estimable pairs within each fixed level.{1}',
      adjustmentLabels[correction],
      mixed ? tx('同组不同测量按行配对。', ' Measurements within groups are paired by row.') : '',
    ),
    table(
      pairsTitle,
      [
        tx('固定水平', 'Fixed level'),
        tx('第一项', 'First'),
        tx('第二项', 'Second'),
        tx('差值', 'Difference'),
        'SE',
        'df',
        't',
        tx('双侧 p', 'Two-tailed p'),
        tx('校正 p', 'Adjusted p'),
      ],
      comparisons,
    ),
  )
  const chart: ReportChart = {
    title: tx('交互图', 'Interaction plot'),
    x: factorB,
    y: mixed ? tx('均值', 'Mean') : tx('{0} 均值', 'Mean of {0}', options.value),
    categories: b.labels,
    series: a.labels.map((name, i) => ({ name: factorA + ' = ' + name, data: means[i] })),
  }
  return { report: parts.join('\n\n'), chart, tables }
}
