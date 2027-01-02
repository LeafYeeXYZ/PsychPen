import { calculatePower, type PowerOptions } from 'psychpen/power'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import { formatStatistic, proportionLabel } from '../utils'
import { table } from './analysisResult'
import { calculationBreaks } from './groups'
import { reportHeader } from './reportLabel'

export type { PowerOptions }
export const powerKinds = (tr: Translate = tx) =>
  ({
    independent: tr('两独立样本 t 检验（等组）', 'Independent t-test (equal groups)'),
    paired: tr('配对样本 t 检验', 'Paired t-test'),
    one: tr('单样本 t 检验', 'One-sample t-test'),
    correlation: tr('Pearson 相关', 'Pearson correlation'),
    anova: tr('单因素方差分析（等组）', 'One-way ANOVA (equal groups)'),
    regression: tr('多元回归 · ΔR²', 'Multiple regression · ΔR²'),
  }) satisfies Record<PowerOptions['kind'], string>
export const effectNames = (tr: Translate = tx) =>
  ({
    independent: 'Cohen’s d',
    paired: tr('差值标准化 dᶻ', 'Paired differences (dᶻ)'),
    one: 'Cohen’s d',
    correlation: '|ρ|',
    anova: 'Cohen’s f',
    regression: tr('增量 f²', 'Incremental f²'),
  }) satisfies Record<PowerOptions['kind'], string>
export const powerModes = (tr: Translate = tx) =>
  ({
    size: tr('事前分析 · 求样本量', 'A priori · Sample size'),
    sensitivity: tr('敏感性分析 · 求最小可检出效应', 'Sensitivity · Minimum detectable effect'),
    power: tr('已知效应和样本量 · 求检验力', 'Power · Given effect and sample size'),
  }) satisfies Record<PowerOptions['mode'], string>

export async function powerReport(_rows: DataRow[], v: PowerOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { kind, mode, alpha, target, predictors, tested } = v
  const { n, k, e, p, recruit, loss, ftest, twoSided } = await calculatePower(
    v,
    calculationBreaks(signal),
  )
  signal.throwIfAborted()
  const design =
    kind === 'regression'
      ? tx(
          '完整模型 {0} 个预测变量，新增 {1} 个。f² = ΔR² / (1 − 完整模型 R²)，非中心参数为 N × f²。',
          'Full model: {0} predictors, including {1} added predictors. f² = ΔR² / (1 − full model R²). Noncentrality = N × f².',
          predictors,
          tested,
        )
      : kind === 'correlation'
        ? tx('采用带偏差修正的 Fisher z 近似。', 'Bias-corrected Fisher z approximation.')
        : kind === 'paired'
          ? tx(
              '以配对差值的标准差标准化，每人须完成两次测量。',
              'Standardized by the SD of paired differences. Each participant completes both measurements.',
            )
          : kind === 'anova'
            ? tx(
                '各组样本量相等，采用非中心 F 分布。',
                'Equal group sizes and a noncentral F distribution.',
              )
            : tx('采用非中心 t 分布。', 'Noncentral t distribution.')
  return [
    tx('## 统计检验力与样本量', '## Power and sample size'),
    tx(
      '{0} · {1}。α = {2}，{3}。{4}',
      '{0} · {1}. α = {2}, {3}.{4}',
      powerKinds()[kind],
      powerModes()[mode],
      proportionLabel(alpha),
      ftest
        ? tx('F 右尾', 'right-tailed F')
        : twoSided
          ? tx('双尾', 'Two-tailed')
          : tx('单尾（效应与假设同向）', 'one-tailed (prespecified direction)'),
      mode === 'power' || target === undefined
        ? ''
        : tx('目标检验力为 {0}。', ' Target power: {0}.', proportionLabel(target)),
    ),
    table(
      [
        effectNames()[kind],
        ...(k > 1
          ? [
              tx('组数', 'Groups'),
              tx('每组有效 n', 'Valid n per group'),
              tx('总有效 N', 'Total valid N'),
            ]
          : [tx('有效 N', 'Valid N')]),
        tx('设计检验力', 'Design power'),
      ].map(reportHeader),
      [
        [
          formatStatistic(e, 3, kind === 'correlation'),
          ...(k > 1 ? [k, n] : []),
          n * k,
          formatStatistic(p, 3, true, mode !== 'sensitivity' && target ? [target] : []),
        ],
      ],
    ),
    mode === 'size'
      ? tx(
          '按 {0}% 预计流失率向上取整，建议招募 **{1} 人**{2}。',
          'Allowing {0}% attrition, recruit **{1} participants**{2} (rounded up).',
          loss,
          recruit * k,
          k > 1 ? tx('，每组 {0} 人', ', {0} per group', recruit) : '',
        )
      : '',
    design,
  ]
    .filter(Boolean)
    .join('\n\n')
}
