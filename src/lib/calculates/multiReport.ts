import { factorialAnova, factorialRepeatedMeasuresAnova } from 'psychpen/anova'

import { tx } from '../locale'
import {
  bounded,
  createTables,
  bounds as interval,
  probability,
  value as stat,
} from '../publication/table'
import { correlationCorrections } from './adjust'
import { sampleSize, type ReportChart } from './analysisResult'
import { partialEtaInterval, partialEtaNote } from './effectIntervals'
import { reportLabel } from './reportLabel'
import type { FactorialJob, MultiOptions } from './runFactorial'

type Fit = Awaited<ReturnType<typeof factorialAnova>>
type Effect = Fit['main'][number]
const label = (row: (string | number)[]) => row.join(' × ')
const at = (names: string[], levels: (string | number)[]) =>
  names.map((v, i) => v + ' = ' + levels[i]).join(', ')
const term = (effect: Effect) => label(effect.names)

const row = (e: Effect, n?: number) => [
  stat(e.ss),
  e.df1,
  stat(e.ms),
  stat(e.errorSS),
  e.df2,
  stat(e.mse),
  stat(e.f),
  probability(e.p),
  bounded(e.eta),
  ...(n ? [partialEtaInterval(e, n)] : []),
]

function plotDesign(opt: MultiOptions) {
  const { between = [], within = [], facet, hold = [] } = opt
  const names = [...within.map((f) => f.name), ...between]
  const fixed = hold.map((f) => f.name)
  const available = names.filter((name) => name !== facet && !fixed.includes(name))
  const x = opt.x ?? available.find((name) => name !== opt.line)
  const line = opt.line ?? available.find((name) => name !== x)
  if (!x || !line || x === line || !available.includes(x) || !available.includes(line))
    throw new Error(
      tx(
        '请为横轴和分组线保留两个不同的因素',
        'Reserve two distinct factors for the x-axis and lines',
      ),
    )
  return [x, line, ...(facet ? [facet] : []), ...fixed]
}

function chartFor(fit: Fit, opt: MultiOptions, axes: string[]): ReportChart {
  const { hold = [], facet, error = 'ci' } = opt
  const [x, line] = axes
  const levels = (name: string) =>
    fit.factors.find((f) => f.name === name)?.levels.map(String) ?? []
  const categories = levels(x)
  const series: ReportChart['series'] = []
  const panels = facet ? levels(facet) : ['']
  const points = new Map(
    fit.plot?.map((point) => [JSON.stringify(point.levels.map(String)), point]),
  )
  for (const panel of panels)
    for (const group of levels(line)) {
      const data: number[] = [],
        intervals: [number, number][] = []
      for (const level of categories) {
        const key = [level, group, ...(facet ? [panel] : []), ...hold.map((item) => item.level)]
        const point = points.get(JSON.stringify(key))
        if (!point)
          throw new Error(
            tx('请检查交互图的固定水平', 'Check the fixed levels in the interaction plot'),
          )
        data.push(point.mean)
        if (error === 'ci') intervals.push([point.low, point.high])
        if (error === 'se') intervals.push([point.mean - point.se, point.mean + point.se])
      }
      series.push({
        name: line + ' = ' + group,
        panel: facet ? facet + ' = ' + panel : undefined,
        data,
        intervals: intervals.length ? intervals : undefined,
      })
    }
  return {
    title: [tx('交互图', 'Interaction plot'), ...hold.map((v) => v.name + ' = ' + v.level)].join(
      ' · ',
    ),
    x,
    y:
      tx('估计边际均值', 'Estimated marginal mean') +
      { ci: ' (95% CI)', se: ' (± SE)', none: '' }[error],
    categories,
    series,
  }
}

function sphericity(
  parts: string[],
  table: ReturnType<typeof createTables>['table'],
  scope: string,
  effects: { name: string; effect: Effect }[],
) {
  const rows = effects.flatMap(({ name, effect }) =>
    effect.sphericity ? [{ name, effect, s: effect.sphericity }] : [],
  )
  if (!rows.length) return
  const title = tx('效应', 'Effect')
  parts.push(
    '### ' + tx('球形性检验与校正', 'Sphericity tests and corrections'),
    table(
      tx('{0} · 球形性检验', '{0} · Sphericity tests', scope),
      [title, 'Mauchly W', 'χ²', 'df', 'p', 'GG ε', 'HF ε', 'LB ε'],
      rows.map(({ name, s }) => [
        name,
        bounded(s.w),
        stat(s.chi2),
        s.df,
        probability(s.p),
        bounded(s.gg),
        bounded(s.hf),
        bounded(s.lower),
      ]),
    ),
    tx(
      '球形性不成立时，优先参考 Greenhouse–Geisser（GG）校正。HF 为 Huynh–Feldt 校正，LB 为下界校正。',
      'If sphericity fails, use Greenhouse–Geisser (GG). HF denotes Huynh–Feldt and LB the lower bound.',
    ),
    table(
      tx('{0} · 球形性校正', '{0} · Sphericity corrections', scope),
      [title, tx('校正', 'Correction'), 'df₁', 'df₂', 'F', 'p'],
      rows.flatMap(({ name, effect }) =>
        effect.corrections.map((c) => [
          name,
          { gg: 'GG', hf: 'HF', lower: 'LB' }[c.method],
          stat(c.df1),
          stat(c.df2),
          stat(effect.f),
          probability(c.p),
        ]),
      ),
    ),
  )
  if (rows.some(({ s }) => !Number.isFinite(s.p)))
    parts.push(
      tx(
        '部分效应因样本不足或协方差奇异无法检验球形性。可估计的校正仍列出。',
        'Small samples or singular covariance prevent some sphericity tests. Available corrections are shown.',
      ),
    )
}

export async function buildFactorial({ groups, samples, opt, total }: FactorialJob) {
  const { within = [], between = [], test = [], by = [], correction = 'holm' } = opt
  if (by.length && !test.length) throw new Error(tx('请选择要检验的因素', 'Select a term to test'))
  const plot = plotDesign(opt)
  const options = {
    plot,
    correction,
    marginal: opt.marginal?.length ? opt.marginal : undefined,
    simple: test.length ? { test, by } : undefined,
  }
  const fit = within.length
    ? await factorialRepeatedMeasuresAnova({ within, samples, between: groups }, options)
    : await factorialAnova(samples[0], groups, options)
  const { main, cells, levene, marginal, simple } = fit
  const title = within.length
    ? between.length
      ? tx('多因素混合设计方差分析', 'Factorial mixed-design ANOVA')
      : tx('多因素重复测量方差分析', 'Factorial repeated-measures ANOVA')
    : tx('多因素方差分析', 'Factorial ANOVA')
  const fixedN = within.length ? undefined : fit.n
  const header = [
    tx('效应', 'Effect'),
    'SS',
    'df₁',
    'MS',
    tx('误差 SS', 'Error SS'),
    'df₂',
    'MSE',
    'F',
    'p',
    tx('偏 η²', 'Partial η²'),
    ...(within.length ? [] : ['95% CI']),
  ]
  const summary = [sampleSize(fit.n, total)]
  if (opt.value) summary.push(tx('因变量为“{0}”。', 'Outcome: {0}.', reportLabel(opt.value)))
  if (between.length)
    summary.push(tx('组间因素为 {0}。', 'Between subjects: {0}.', label(between.map(reportLabel))))
  if (within.length)
    summary.push(
      tx(
        '组内因素为 {0}。',
        'Within subjects: {0}.',
        label(within.map((v) => reportLabel(v.name))),
      ),
    )
  const { tables, table } = createTables()
  const mainTitle = tx('主效应与交互效应', 'Main effects and interactions')
  const parts = [
    '## ' + title,
    summary.join(' '),
    '### ' + mainTitle,
    tx(
      '采用 III 型平方和，未固定的其他因素各水平等权。表中自由度和 p 值未经校正。',
      'Type III sums of squares, with equal weights across remaining levels. Degrees of freedom and p values are unadjusted.',
    ),
    ...(fixedN ? [partialEtaNote()] : []),
    table(
      mainTitle,
      header,
      main.map((e) => [term(e), ...row(e, fixedN)]),
    ),
  ]
  if (
    main.some((e) => !Number.isFinite(e.f)) ||
    simple.some(
      ({ effect, pairs }) => !Number.isFinite(effect.f) || pairs.some((p) => !Number.isFinite(p.t)),
    )
  )
    parts.push(
      tx(
        '误差项无变异的效应或比较无法检验，不计入多重校正。',
        'Tests with zero error variance are unavailable and excluded from adjustment.',
      ),
    )
  sphericity(
    parts,
    table,
    mainTitle,
    main.map((effect) => ({ name: term(effect), effect })),
  )
  const condition = tx('条件', 'Condition')
  const summariesTitle = tx('各组合的描述统计', 'Cell summaries')
  parts.push(
    '### ' + summariesTitle,
    table(
      summariesTitle,
      [...fit.factors.map((f) => f.name), 'n', tx('均值', 'Mean'), 'SD'],
      cells.map((c) => [...c.levels.map(String), c.n, stat(c.mean), stat(c.sd)]),
    ),
  )
  if (levene.length) {
    const leveneTitle = tx('Levene 方差齐性检验', 'Levene’s test for equal variances')
    parts.push(
      '### ' + leveneTitle,
      table(
        leveneTitle,
        [condition, 'df₁', 'df₂', 'F', 'p'],
        levene.map((v) => [
          label(v.levels) || (opt.value ?? ''),
          v.df1,
          v.df2,
          stat(v.f),
          probability(v.p),
        ]),
      ),
    )
    if (levene.some((v) => !Number.isFinite(v.f)))
      parts.push(
        tx(
          '组内样本不足或绝对离差没有变异时无法检验方差齐性。',
          'Insufficient replication or constant absolute deviations prevent a variance test.',
        ),
      )
  }
  const meansTitle = tx('估计边际均值', 'Estimated marginal means')
  parts.push(
    '### ' + meansTitle,
    tx(
      '边际均值的 95% 置信区间未作多重校正。',
      'The 95% intervals for marginal means are pointwise.',
    ),
    table(
      meansTitle,
      [...marginal.names, tx('均值', 'Mean'), 'SE', 'df', '95% CI'],
      marginal.means.map((m) => [
        ...m.levels.map(String),
        stat(m.mean),
        stat(m.se),
        m.df,
        interval(m.low, m.high, false),
      ]),
    ),
  )
  if (simple.length) {
    const corrected = correction !== 'none'
    const adjusted = corrected ? [tx('校正 p', 'Adjusted p')] : []
    const name = (v: Fit['simple'][number]) =>
      [label(test), at(by, v.levels)].filter(Boolean).join(' · ')
    const method = correlationCorrections()[correction]
    const testTitle = tx('指定效应', 'Selected tests')
    parts.push(
      '### ' + tx('指定效应与两两比较', 'Selected tests and pairwise comparisons'),
      tx('使用完整模型的合并残差。', 'Tests use pooled full-model residuals. ') +
        (corrected
          ? tx(
              '适用时先做 GG 校正。{0} 校正涵盖所有可检验的指定效应，各固定组合内的两两比较分别校正。',
              'GG correction applies first where relevant. {0} adjustment covers all estimable selected effects and separately the pairs within each fixed combination.',
              method,
            )
          : tx('未作多重比较校正。', 'No adjustment for multiple comparisons.')),
      table(
        testTitle,
        [...header, ...adjusted],
        simple.map((v) => [
          name(v),
          ...row(v.effect, fixedN),
          ...(corrected ? [probability(v.adjusted)] : []),
        ]),
      ),
    )
    sphericity(
      parts,
      table,
      testTitle,
      simple.map((v) => ({ name: name(v), effect: v.effect })),
    )
    parts.push(
      tx(
        '差值为第一项减第二项。95% 置信区间未做多重校正。',
        'Differences are first minus second. The 95% intervals are pointwise.',
      ),
      table(
        tx('两两比较', 'Pairwise comparisons'),
        [
          condition,
          tx('第一项', 'First'),
          tx('第二项', 'Second'),
          tx('差值', 'Difference'),
          'SE',
          'df',
          't',
          'p',
          ...adjusted,
          '95% CI',
        ],
        simple.flatMap((v) =>
          v.pairs.map((p) => [
            name(v),
            label(p.first),
            label(p.second),
            stat(p.diff),
            stat(p.se),
            p.df,
            stat(p.t),
            probability(p.p),
            ...(corrected ? [probability(p.adjusted)] : []),
            p.se > 0 ? interval(p.low, p.high, false) : '—',
          ]),
        ),
      ),
    )
  }
  return { report: parts.join('\n\n'), chart: chartFor(fit, opt, plot), tables }
}
