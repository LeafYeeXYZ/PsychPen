import { effectSize, type EffectEstimate, type EffectSizeOptions } from 'psychpen/effects'
import type { PowerOptions } from 'psychpen/power'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale'
import {
  bounded,
  boundedCI,
  bounds,
  estimate,
  tableMarkdown,
  type ResultTable,
} from '../publication/table'

export type EffectsOptions = EffectSizeOptions

export const effectKinds = (tr: Translate = tx) =>
  ({
    independent: tr('两独立样本', 'Independent groups'),
    paired: tr('配对样本', 'Paired samples'),
    one: tr('单样本', 'One sample'),
    anova: tr('组间方差分析', 'Between-subjects ANOVA'),
    regression: tr('多元回归 · ΔR²', 'Multiple regression · ΔR²'),
    correlation: tr('Pearson 相关', 'Pearson correlation'),
    convert: tr('效应量换算', 'Effect size conversion'),
  }) satisfies Record<EffectsOptions['kind'], string>

export const effectSources = (tr: Translate = tx) => ({
  d: 'Cohen’s d',
  r: tr('点二列相关 r', 'Point-biserial r'),
  eta2: 'η²',
  f: 'Cohen’s f',
  f2: 'Cohen’s f²',
})

const measures = (v: Partial<EffectsOptions>) =>
  ({
    ...effectSources(),
    dz: 'Cohen’s dz',
    g: 'Hedges’ g',
    glass: 'Glass’s Δ',
    partialEta2: tx('偏 η²', 'Partial η²'),
    omega2: 'ω²',
    r: v.kind === 'convert' ? effectSources().r : 'Pearson r',
  }) satisfies Record<EffectEstimate['measure'], string>

function sampleText(v: EffectsOptions) {
  switch (v.kind) {
    case 'one':
      return tx(
        'n = {0}，样本均值 − 参考值 = {1}，SD = {2}。',
        'n = {0}, sample mean − reference = {1}, SD = {2}.',
        v.n,
        v.difference,
        v.sd,
      )
    case 'paired':
      return tx(
        '{0} 对，均值差（A − B）= {1}，差值标准差 = {2}。',
        '{0} pairs, mean difference (A − B) = {1}, SD of differences = {2}.',
        v.n,
        v.difference,
        v.sd,
      )
    case 'independent':
      return tx(
        '均值差（A − B）= {0}。A 组 n = {1}，SD = {2}。B 组 n = {3}，SD = {4}。',
        'Mean difference (A − B) = {0}. Group A had n = {1}, SD = {2}. Group B had n = {3}, SD = {4}.',
        v.difference,
        v.nA,
        v.sdA,
        v.nB,
        v.sdB,
      )
    case 'anova':
    case 'regression':
      return tx(
        'N = {0}，F({1}, {2}) = {3}。',
        'N = {0}, F({1}, {2}) = {3}.',
        v.n,
        v.df1,
        v.df2,
        v.fStatistic,
      )
    case 'correlation':
      return tx('有效配对数为 {0}。', 'Based on {0} complete pairs.', v.n)
    case 'convert':
      return tx(
        '由 {0} = {1} 换算。',
        'Converted from {0} = {1}.',
        effectSources()[v.from],
        v.value,
      )
  }
}

function notes(v: EffectsOptions, results: EffectEstimate[]) {
  if (v.kind === 'convert')
    return [
      v.from === 'd' || v.from === 'r'
        ? tx(
            'A 组（n = {0}）编码为 1，B 组（n = {1}）编码为 0。d 按合并标准差计算。',
            'Group A (n = {0}) is coded 1 and B (n = {1}) is coded 0. The denominator of d is the pooled SD.',
            v.nA,
            v.nB,
          )
        : tx(
            '换算要求效应和误差项相同，f² = η² / (1 − η²)。',
            'Conversion assumes the same effect and error term, with f² = η² / (1 − η²).',
          ),
    ]
  const lines: string[] = []
  if (v.kind === 'one' || v.kind === 'paired' || v.kind === 'independent') {
    if (v.kind === 'independent')
      lines.push(
        tx(
          'd 和 g 用合并标准差，区间假设两组总体方差相等。',
          'Both d and g use the pooled SD. Their intervals assume equal population variances.',
        ),
        v.sdB === 0
          ? tx(
              '对照组 B 的标准差为零，无法计算 Glass’s Δ。',
              'Glass’s Δ is undefined because the SD in control group B is zero.',
            )
          : tx(
              'Glass’s Δ 用对照组 B 的标准差，区间采用正态近似。',
              'Glass’s Δ uses the SD in control group B and a normal approximation for its interval.',
            ),
      )
    lines.push(
      results.some((r) => r.measure === 'g')
        ? tx(
            'g 校正小样本偏差，与 {0} 共用总体标准化均差的非中心 t 区间。',
            'Hedges’ g corrects small-sample bias. It shares the noncentral t interval for the population standardized difference with {0}.',
            v.kind === 'paired' ? 'dz' : 'd',
          )
        : tx(
            '自由度为 1，无法计算 Hedges’ g。',
            'Hedges’ g is undefined with one degree of freedom.',
          ),
    )
  } else if (v.kind === 'anova') {
    lines.push(
      v.n === v.df1 + v.df2 + 1
        ? tx(
            'η²、偏 η² 与 ω² 的区间估计同一总体解释率。',
            'The intervals for η², partial η² and ω² target the same population variance proportion.',
          )
        : tx(
            '仅凭该项 F 值可得偏 η² 和 f，计算 η² 和 ω² 还需总平方和等信息。',
            'This F test gives partial η² and f. Estimating η² and ω² also requires information about the total sum of squares.',
          ),
    )
  } else if (v.kind === 'regression') {
    lines.push(
      tx(
        'f² = ΔR² / (1 − 完整模型 R²)，区间以预测变量取值固定为前提。',
        'f² = ΔR² / (1 − full-model R²). The interval conditions on the observed predictors.',
      ),
    )
  } else if (v.kind === 'correlation') {
    return [
      results[0].ci
        ? tx('区间采用 Fisher z 近似。', 'The interval uses the Fisher z approximation.')
        : tx(
            'Fisher z 区间要求 n > 3 且 |r| < 1。',
            'The Fisher z interval requires n > 3 and |r| < 1.',
          ),
    ]
  }
  if (results.some((r) => r.method === 'noncentralF'))
    lines.push(
      tx(
        '区间按固定设计由非中心 F 分布反演得到。',
        'Intervals use noncentral F inversion for a fixed design.',
      ),
    )
  if (results.some((r) => !r.ci))
    lines.push(
      tx(
        '破折号表示无法给出该置信水平下的区间。',
        'A dash marks an unavailable interval at this confidence level.',
      ),
    )
  return lines
}

export function effectsReport(_rows: DataRow[], v: EffectsOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const results = effectSize(v)
  const label = measures(v)
  const convert = v.kind === 'convert'
  const confidence = Number(((1 - (v.alpha ?? 0.05)) * 100).toPrecision(12))
  const title = convert
    ? effectKinds().convert
    : tx('效应量 · {0}', 'Effect sizes · {0}', effectKinds()[v.kind])
  const table: ResultTable = {
    id: 'effects',
    title,
    sample: sampleText(v),
    confidence: convert ? undefined : confidence,
    headers: [
      tx('效应量', 'Effect size'),
      convert ? tx('数值', 'Value') : tx('估计值', 'Estimate'),
      ...(convert ? [] : [tx('{0}% 置信区间', '{0}% CI', confidence)]),
    ],
    rows: results.map(({ measure, value, ci }) => {
      const unit = ['r', 'eta2', 'partialEta2', 'omega2'].includes(measure)
      return [
        label[measure],
        unit ? bounded(value) : estimate(value),
        ...(convert ? [] : [ci ? (unit ? boundedCI(...ci) : bounds(...ci)) : '—']),
      ]
    }),
  }
  const report = ['## ' + title, tableMarkdown(table), table.sample, ...notes(v, results)].join(
    '\n\n',
  )
  return { report, tables: [table] }
}

export function powerFromEffects(
  v: Partial<EffectsOptions>,
  table?: ResultTable,
  destination?: 'anova' | 'regression',
): Partial<PowerOptions> | undefined {
  if (!v.kind || table?.id !== 'effects') return
  const kind = v.kind === 'convert' ? (destination ?? 'independent') : v.kind
  const labels = measures(v)
  const metric = {
    independent: labels.d,
    one: labels.d,
    paired: labels.dz,
    anova: labels.f,
    regression: labels.f2,
    correlation: labels.r,
  }[kind]
  const cell = table.rows.find(([name]) => name === metric)?.[1]
  if (typeof cell !== 'object' || cell.kind !== 'estimate') return
  const effect = Math.abs(cell.value)
  if (effect < 0.000001 || effect > (kind === 'correlation' ? 0.999999 : 100)) return
  const input = { kind, effect }
  if (v.kind === 'anova' || v.kind === 'regression') {
    if (!v.n || !v.df1 || !v.df2) return
    if (v.kind === 'anova') {
      const groups = v.df1 + 1
      if (groups > 100 || v.n !== groups + v.df2) return
      return { ...input, groups }
    }
    const predictors = v.n - v.df2 - 1
    if (predictors > 500) return
    return { ...input, predictors, tested: v.df1 }
  }
  // A converted effect carries no design counts. Clear the Power form defaults.
  if (kind === 'anova') return { ...input, groups: undefined }
  if (kind === 'regression') return { ...input, predictors: undefined, tested: undefined }
  return input
}
