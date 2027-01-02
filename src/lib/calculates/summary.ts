import { summaryAnalysis, type SummaryInput, type SummaryResult } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale'
import * as pub from '../publication/table'
import { proportionLabel } from '../utils'
import { anovaIntervals, standardizedCI, standardizedNotes } from './effectIntervals'

export type SummaryOptions = SummaryInput & { pairedMode?: 'difference' | 'correlation' }

export const summaryMethods = (tr: Translate = tx) =>
  ({
    oneT: tr('单样本 t 检验', 'One-sample t-test'),
    independentT: tr('独立样本 t 检验（等方差）', 'Pooled two-sample t-test'),
    welchT: tr('Welch 独立样本 t 检验', 'Welch’s two-sample t-test'),
    pairedT: tr('配对样本 t 检验', 'Paired t-test'),
    oneZ: tr('单样本 Z 检验', 'One-sample Z test'),
    independentZ: tr('独立样本 Z 检验', 'Independent-samples Z test'),
    anova: tr('单因素方差分析', 'One-way ANOVA'),
    welchAnova: tr('Welch 单因素方差分析', 'Welch’s one-way ANOVA'),
    pearson: tr('Pearson 相关检验与区间', 'Pearson correlation test and CI'),
    mean: tr('均值置信区间', 'Mean CI'),
    difference: tr('独立样本均值差置信区间', 'Independent mean difference CI'),
    variance: tr('方差置信区间', 'Variance CI'),
    sd: tr('标准差置信区间', 'Standard deviation CI'),
    proportion: tr('比例置信区间', 'Proportion CI'),
  }) satisfies Record<SummaryInput['method'], string>

function measure(method: SummaryInput['method']) {
  switch (method) {
    case 'oneT':
    case 'oneZ':
    case 'mean':
      return tx('均值', 'Mean')
    case 'variance':
      return tx('方差', 'Variance')
    case 'sd':
      return tx('标准差', 'SD')
    case 'proportion':
      return tx('比例', 'Proportion')
    case 'pearson':
      return 'Pearson r'
    default:
      return tx('均值差 A − B', 'Mean difference A − B')
  }
}

function description(v: SummaryInput, r: SummaryResult) {
  switch (v.method) {
    case 'difference':
      return v.pooled
        ? tx('按等方差假设计算区间。', 'The interval assumes equal variances.')
        : tx('采用 Welch 区间。', 'The interval uses Welch’s method.')
    case 'variance':
    case 'sd':
      return tx('χ² 区间假定总体服从正态分布。', 'The χ² interval assumes a normal population.')
    case 'proportion':
      return tx('采用 Wilson 得分区间。', 'Wilson score interval.')
    case 'pearson':
      return r.ci
        ? tx(
            '双侧检验的原假设为 ρ = 0，区间采用 Fisher z 近似。',
            'Two-sided test of ρ = 0 with an approximate Fisher z interval.',
          )
        : tx(
            '双侧检验的原假设为 ρ = 0。Fisher z 区间要求至少 4 对观测且 |r| < 1。',
            'Two-sided test of ρ = 0. A Fisher z interval requires at least four pairs and |r| < 1.',
          )
    case 'oneT':
    case 'oneZ':
    case 'pairedT':
    case 'independentT':
    case 'independentZ':
    case 'welchT': {
      const direction = { 'two.sided': '≠', less: '＜', greater: '＞' }[
        v.alternative ?? 'two.sided'
      ]
      const parameter = v.method === 'oneT' || v.method === 'oneZ' ? 'μ' : 'μA − μB'
      return tx(
        '备择假设为 {0} {1} {2}。',
        'The alternative is {0} {1} {2}.',
        parameter,
        direction,
        v.mu ?? 0,
      )
    }
    default:
      return ''
  }
}

function effect(v: SummaryInput, r: SummaryResult) {
  if (
    r.cohenD !== undefined &&
    (v.method === 'oneT' ||
      v.method === 'pairedT' ||
      v.method === 'independentT' ||
      v.method === 'welchT')
  ) {
    const d = r.cohenD
    const kind = {
      oneT: 'one',
      pairedT: 'paired',
      independentT: 'independent',
      welchT: 'welch',
    } as const
    const label = v.method === 'pairedT' ? 'Cohen’s dz' : 'Cohen’s d'
    const ci =
      v.method === 'welchT'
        ? undefined
        : 'a' in v
          ? standardizedCI(d, v.a.n, r.alpha, v.b.n)
          : standardizedCI(d, v.n, r.alpha)
    return { label, estimate: d, ci, notes: standardizedNotes(kind[v.method], v.mu ?? 0) }
  }
  if (r.eta2 !== undefined && r.f !== undefined && r.df1 !== undefined && r.df2 !== undefined) {
    return {
      label: 'η²',
      estimate: r.eta2,
      ci: anovaIntervals(r.f, r.df1, r.df2, r.n, r.alpha).eta2,
      notes: [
        tx('η² 的区间按固定效应模型计算。', 'The η² interval assumes a fixed-effects model.'),
      ],
    }
  }
}

export function summaryReport(_rows: DataRow[], v: SummaryOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const r = summaryAnalysis(v)
  const title = summaryMethods()[v.method]
  const confidence = Number(((1 - r.alpha) * 100).toPrecision(12))
  const sample = tx('汇总数据', 'Summary data')
  const notes = [description(v, r)]
  if (v.method === 'pairedT' && 'sdA' in v)
    notes.push(
      tx(
        '差值标准差由 SD(A) = {0}、SD(B) = {1} 和 <i>r</i> = {2} 推算。',
        'The SD of differences uses SD(A) = {0}, SD(B) = {1} and <i>r</i> = {2}.',
        v.sdA,
        v.sdB,
        proportionLabel(v.r),
      ),
    )
  const columns: [string, pub.Cell][] = [
    [v.method === 'pairedT' ? tx('配对数', 'Pairs') : 'N', r.n],
  ]
  if (v.method === 'proportion') columns.push([tx('事件次数', 'Events'), v.successes])
  const bounded = v.method === 'pearson' || v.method === 'proportion'
  if (r.estimate !== undefined)
    columns.push([measure(v.method), bounded ? pub.bounded(r.estimate) : pub.value(r.estimate)])
  if (v.method === 'oneZ') columns.push([tx('总体标准差', 'Population SD'), pub.value(v.sigma)])
  if (v.method === 'oneT' || v.method === 'mean') columns.push(['SD', pub.value(v.sd)])
  if (r.sdDiff !== undefined)
    columns.push([tx('差值标准差', 'SD of differences'), pub.value(r.sdDiff)])
  if (r.se !== undefined) columns.push(['SE', pub.estimate(r.se)])
  for (const [label, df] of [
    ['df', r.df],
    ['df₁', r.df1],
    ['df₂', r.df2],
  ] as const)
    if (df !== undefined) columns.push([label, Number.isInteger(df) ? df : pub.value(df)])
  if (r.t !== undefined) columns.push(['t', pub.value(r.t)])
  if (r.z !== undefined) columns.push(['Z', pub.value(r.z)])
  if (r.f !== undefined) columns.push(['F', pub.value(r.f)])
  if (r.p !== undefined) columns.push(['p', pub.probability(r.p, undefined, r.alpha)])
  if (r.ci) {
    const [lo, hi] = r.ci
    if (lo === -Infinity)
      columns.push([tx('{0}% 置信上限', '{0}% upper bound', confidence), pub.value(hi)])
    else if (hi === Infinity)
      columns.push([tx('{0}% 置信下限', '{0}% lower bound', confidence), pub.value(lo)])
    else
      columns.push([
        tx('{0}% 置信区间', '{0}% CI', confidence),
        bounded ? pub.boundedCI(lo, hi) : pub.bounds(lo, hi, false),
      ])
  }
  const tables: pub.ResultTable[] = [
    {
      id: 'inference',
      title,
      n: r.n,
      sample,
      confidence: r.ci ? confidence : undefined,
      headers: columns.map(([label]) => label),
      rows: [columns.map(([, cell]) => cell)],
    },
  ]
  const size = effect(v, r)
  if (size) {
    const { label, estimate, ci } = size
    tables.push({
      id: 'effect',
      title: tx('效应量', 'Effect size'),
      n: r.n,
      sample,
      confidence: ci ? confidence : undefined,
      headers: [label, ...(ci ? [tx('{0}% 双侧置信区间', '{0}% two-sided CI', confidence)] : [])],
      rows: [
        [
          v.method === 'anova' ? pub.bounded(estimate) : pub.value(estimate),
          ...(ci ? [v.method === 'anova' ? pub.boundedCI(...ci) : pub.bounds(...ci, false)] : []),
        ],
      ],
    })
    notes.push(...size.notes)
    if (!ci && v.method !== 'welchT')
      notes.push(
        tx('无法可靠估计效应量区间。', 'The effect size interval could not be estimated reliably.'),
      )
  }
  if ('a' in v || 'groups' in v) {
    const groups = 'a' in v ? [v.a, v.b] : v.groups
    tables.push({
      id: 'groups',
      title: tx('各组汇总数据', 'Group summaries'),
      n: r.n,
      sample,
      headers: [
        tx('组别', 'Group'),
        'n',
        tx('均值', 'Mean'),
        v.method === 'independentZ' ? tx('总体标准差', 'Population SD') : 'SD',
      ],
      rows: groups.map((g, i) => [
        'a' in v ? ['A', 'B'][i] : i + 1,
        g.n,
        pub.value(g.mean),
        pub.value('sigma' in g ? g.sigma : g.sd),
      ]),
    })
  }
  const report = [
    '## ' + title + ' · ' + sample,
    ...tables.map(pub.tableMarkdown),
    notes.filter(Boolean).join(tx('', ' ')),
  ]
    .filter(Boolean)
    .join('\n\n')
  return { report, tables }
}
