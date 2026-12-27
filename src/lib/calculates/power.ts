import type { DataRow } from '../../types'
import { calculatePower, type PowerOptions } from '../statistics/power'
import { table } from './analysisResult'
import { calculationBreaks } from './groups'
import { reportLabel } from './reportLabel'

export type { PowerOptions }
export const powerKinds = {
  independent: '两独立样本 t 检验（等组）',
  paired: '配对样本 t 检验',
  one: '单样本 t 检验',
  correlation: 'Pearson 相关',
  anova: '单因素方差分析（等组）',
  regression: '多元回归 · ΔR²',
} satisfies Record<PowerOptions['kind'], string>
export const effectNames = {
  independent: 'Cohen’s d',
  paired: '差值标准化 dᶻ',
  one: 'Cohen’s d',
  correlation: '|ρ|',
  anova: 'Cohen’s f',
  regression: '增量 f²',
} satisfies Record<PowerOptions['kind'], string>
export const powerModes = {
  size: '事前分析 · 求样本量',
  sensitivity: '敏感性分析 · 求最小可检出效应',
  power: '已知效应和样本量 · 求检验力',
} satisfies Record<PowerOptions['mode'], string>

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
      ? `完整模型 ${predictors} 个预测变量，新增 ${tested} 个。f² = ΔR² / (1 − 完整模型 R²)，非中心参数为 N × f²。`
      : kind === 'correlation'
        ? '采用带偏差修正的 Fisher z 近似。'
        : kind === 'paired'
          ? '以配对差值的标准差标准化，每人须完成两次测量。'
          : kind === 'anova'
            ? '各组样本量相等，采用非中心 F 分布。'
            : '采用非中心 t 分布。'
  return [
    '## 统计检验力与样本量',
    `${powerKinds[kind]} · ${powerModes[mode]}。α = ${alpha}，${ftest ? 'F 右尾' : twoSided ? '双尾' : '单尾（效应与假设同向）'}。${mode === 'power' ? '' : '目标检验力为 ' + target + '。'}`,
    table(
      [
        reportLabel(effectNames[kind]),
        '组数',
        k > 1 ? '每组有效 n' : '有效 n',
        '总有效 N',
        '设计检验力',
      ],
      [[Number(e.toPrecision(6)), k, n, n * k, Number(p.toPrecision(6))]],
    ),
    mode === 'size'
      ? `按 ${loss}% 预计流失率向上取整，建议招募 **${recruit * k} 人**${k > 1 ? '，每组 ' + recruit + ' 人' : ''}。`
      : '',
    design +
      ' 效应量应根据先验研究或最小有意义差异确定。设计检验力不能替代本次数据的估计值与置信区间。',
  ]
    .filter(Boolean)
    .join('\n\n')
}
