import type { DataRow } from '../../types'
import { p2t, z2p } from '../statistics/distribution'
import { table } from './analysisResult'
import script from './r/power.R?raw'
import { runR } from './r/runtime'
import { reportLabel } from './reportLabel'

export const powerKinds = {
  independent: '两独立样本 t 检验（等组）',
  paired: '配对样本 t 检验',
  one: '单样本 t 检验',
  correlation: 'Pearson 相关',
  anova: '单因素方差分析（等组）',
  regression: '多元回归 · ΔR²',
}
export const effectNames = {
  independent: 'Cohen’s d',
  paired: '差值标准化 dᶻ',
  one: 'Cohen’s d',
  correlation: '|ρ|',
  anova: 'Cohen’s f',
  regression: '增量 f²',
}
export const powerModes = {
  size: '事前分析 · 求样本量',
  sensitivity: '敏感性分析 · 求最小可检出效应',
  power: '已知效应和样本量 · 求检验力',
}
export interface PowerOptions {
  kind: keyof typeof powerKinds
  mode: keyof typeof powerModes
  alpha: number
  target?: number
  effect?: number
  number?: number
  groups?: number
  tested?: number
  predictors?: number
  alternative?: 'two' | 'one'
  loss?: number
}
const integer = (v: number | undefined, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

function correlationPower(
  { mode, alpha, target = 0.8, number = 4, effect = 0.3 }: PowerOptions,
  twoSided: boolean,
) {
  function at(n: number) {
    // asinh(t / √df) 与 atanh(r临界) 等价，避免 r 在极端分位数处舍入到 1。
    const critical = Math.asinh(p2t(alpha, n - 2, twoSided) / Math.sqrt(n - 2))
    const scale = Math.sqrt(n - 3)
    return (r: number) => {
      if (r === 0) return alpha
      const mean = Math.atanh(r) + r / (2 * (n - 1))
      return z2p((mean - critical) * scale) + (twoSided ? z2p((-mean - critical) * scale) : 0)
    }
  }
  if (mode === 'size') {
    let lo = 3,
      hi = 4
    while (at(hi)(effect) < target) {
      if (hi === 1e6) throw new Error('所需样本量超过 100 万，请核对参数')
      lo = hi
      hi = Math.min(1e6, hi * 2)
    }
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2)
      if (at(mid)(effect) >= target) hi = mid
      else lo = mid
    }
    number = hi
  }
  if (number < 4) throw new Error('Pearson 相关检验力计算至少需要 4 对有效记录')
  const power = at(number)
  if (mode === 'sensitivity') {
    let lo = 0,
      hi = 1 - 1e-12
    if (power(hi) < target) throw new Error('无法在给定范围求解，请核对样本量和目标检验力')
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2
      if (power(mid) >= target) hi = mid
      else lo = mid
    }
    effect = hi
  }
  return [number, 1, effect, power(effect)]
}

export async function powerReport(_rows: DataRow[], v: PowerOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { kind, mode, alpha, target, number, effect, groups, tested, predictors } = v
  if (
    !(alpha > 0 && alpha < 1) ||
    (mode !== 'power' && !(typeof target === 'number' && target > alpha && target < 1))
  )
    throw new Error('请确保 0 < α < 目标检验力 < 1')
  if (mode !== 'size' && !integer(number, 2, 1e6)) throw new Error('请指定有效样本量')
  if (
    mode !== 'sensitivity' &&
    !(
      typeof effect === 'number' &&
      effect > 0 &&
      effect <= (kind === 'correlation' ? 1 - 1e-12 : 100)
    )
  )
    throw new Error('效应量应为正数，相关强度须小于 1')
  if (kind === 'anova' && !integer(groups, 2, 100)) throw new Error('请填写 2 至 100 的组数')
  if (
    kind === 'regression' &&
    (!integer(predictors, 1, 500) || !integer(tested, 1, predictors ?? 0))
  )
    throw new Error('新加入的预测变量数须介于 1 和完整模型的预测变量数之间')
  const loss = mode === 'size' ? (v.loss ?? 0) : 0
  if (!(loss >= 0 && loss < 100)) throw new Error('流失率应介于 0 和 100% 之间')
  const ftest = kind === 'anova' || kind === 'regression'
  const twoSided = ftest || v.alternative !== 'one'
  const [n, k, e, p] =
    kind === 'correlation'
      ? correlationPower(v, twoSided)
      : (
          await runR(
            {
              script,
              columns: [[0]],
              params: {
                kind,
                mode,
                alpha,
                target: target ?? 0.8,
                number: number ?? 2,
                effect: effect ?? 0.3,
                groups: groups ?? 2,
                predictors: predictors ?? 1,
                tested: tested ?? 1,
                twoSided,
              },
              failure: '无法在给定范围求解，请核对样本量、自由度和效应量。每组上限为 100 万。',
            },
            signal,
          )
        ).row('result')
  if (
    ![n, k, e, p].every(Number.isFinite) ||
    p < 0 ||
    p > 1.0000001 ||
    (mode !== 'power' && p + 1e-6 < (target ?? 0))
  )
    throw new Error('检验力计算未收敛，请核对参数')
  const recruit = Math.ceil((n * 100) / (100 - loss))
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
