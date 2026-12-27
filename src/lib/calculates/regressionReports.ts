import type { DataRow } from '../../types'
import { mean, std } from '../statistics/base'
import { p2t, t2p } from '../statistics/distribution'
import {
  LinearRegressionSequential,
  type LinearRegressionStandard,
} from '../statistics/regression/linear'
import {
  coefficient,
  interval,
  probability,
  sampleSize,
  stat,
  table,
  type ReportChart,
} from './analysisResult'
import { completeRows, encodeGroups, numericColumns, uniqueVariables } from './groups'
import { johnsonNeyman, probePoints } from './probes'
import { reportLabel } from './reportLabel'

export type BlockOptions = { blocks: string[][]; y: string }
export type ModerationOptions = {
  x: string
  w: string
  y: string
  kind: 'continuous' | 'categorical'
  reference?: string
  points?: string
  controls?: string[]
}

export function coefficientTable(model: LinearRegressionStandard, names: string[]) {
  const critical = p2t(0.05, model.dfE)
  const parameters = model.coefficients.map((b, i) => {
    const j = i - 1
    const se = model.standardErrors[i]
    const t = model.tValues[i]
    const delta = critical * se
    const beta = i ? (b * model.ivStds[j]) / model.dvStd : NaN
    const partial = i ? t / Math.hypot(t, Math.sqrt(model.dfE)) : NaN
    const vif = i ? model.vif[j] : NaN
    return [
      i ? names[j] : '截距',
      coefficient(b),
      coefficient(se),
      interval(b - delta, b + delta),
      stat(beta),
      stat(t),
      probability(model.pValues[i]),
      stat(partial),
      stat(beta / Math.sqrt(vif)),
      stat(1 / vif),
      stat(vif),
    ]
  })
  return table(
    ['变量', 'B', 'SE', 'B 的 95% CI', 'β', 't', 'p', '偏相关', '半偏相关', '容忍度', 'VIF'],
    parameters,
  )
}

export function robustDiagnostics(model: LinearRegressionStandard, names: string[]) {
  const data = model.diagnostics()
  if (!data) return '模型完全拟合或杠杆值接近 1，无法计算 HC3 与 Cook 距离。'
  const crit = p2t(0.05, model.dfE)
  const top = data.observations.toSorted((a, b) => b.cook - a.cook).slice(0, 10)
  return [
    '### HC3 异方差稳健推断',
    `系数和拟合值保持不变。稳健标准误采用 HC3，t 近似使用残差自由度 ${model.dfE}。`,
    table(
      ['变量', 'B', 'HC3 SE', '95% CI', 't', 'p'],
      data.errors.map((se, i) => {
        const b = model.coefficients[i],
          t = se > 0 ? b / se : NaN
        return [
          i ? names[i - 1] : '截距',
          coefficient(b),
          coefficient(se),
          interval(b - crit * se, b + crit * se),
          stat(t),
          probability(Number.isFinite(t) ? t2p(Math.abs(t), model.dfE) : NaN),
        ]
      }),
    ),
    '### 影响点诊断',
    '按 Cook 距离从大到小显示至多 10 条。序号为筛选后完整样本中的顺序，从 1 开始。请核查记录与模型设定，避免仅凭排名剔除被试。',
    table(
      ['完整样本序号', '杠杆值', '残差', 'Cook 距离'],
      top.map((o) => [o.row, stat(o.h), coefficient(o.residual), coefficient(o.cook)]),
    ),
  ].join('\n\n')
}

export function residualChart(model: LinearRegressionStandard): ReportChart {
  const data = model.iv.map<[number, number]>((row, i) => {
    const fitted = model.calc(row)
    return [fitted, model.dv[i] - fitted]
  })
  return {
    title: '残差图',
    x: '拟合值',
    y: '残差',
    series: [
      { name: '残差', data, scatter: true },
      {
        name: '零线',
        data: [
          [data.reduce((v, [f]) => Math.min(v, f), Infinity), 0],
          [data.reduce((v, [f]) => Math.max(v, f), -Infinity), 0],
        ],
      },
    ],
  }
}

function blockSummary(fit: LinearRegressionSequential, blocks: string[][]) {
  const rows = fit.models.map((model, i) => [
    i + 1,
    blocks[i].join('、'),
    stat(model.r2),
    stat(model.r2adj),
    stat(model.F),
    probability(model.p),
    stat(fit.r2Changes[i]),
    blocks[i].length,
    model.dfE,
    stat(fit.fChanges[i]),
    probability(fit.pChanges[i]),
    stat(fit.r2Changes[i] / (1 - model.r2)),
  ])
  return [
    table(
      [
        '模型',
        '本步加入',
        'R²',
        '调整 R²',
        'F',
        'p',
        'ΔR²',
        'Δdf',
        '残差 df',
        '增量 F',
        '增量 p',
        '增量 f²',
      ],
      rows,
    ),
    '每步与上一步比较，第一步与仅含截距的模型比较。增量 f² = ΔR² / (1 − 本步 R²)。',
    fit.model.SSe === 0 ? '> 模型完全拟合，无法检验相应系数和增量，相关统计量用“—”标示。' : '',
  ]
    .filter(Boolean)
    .join('\n\n')
}

export function blockReport(rows: DataRow[], { blocks, y }: BlockOptions) {
  if (!blocks.length || blocks.some((b) => !b?.length)) throw new Error('请为每个区块选择自变量')
  const names = blocks.flat()
  uniqueVariables([y, ...names])
  const [outcome, ...columns] = numericColumns(rows, [y, ...names])
  const fit = new LinearRegressionSequential(
    outcome.map((_, i) => columns.map((c) => c[i])),
    outcome,
    blocks.map((b) => b.length),
  )
  const report = [
    '## 分块回归',
    `因变量为“${reportLabel(y)}”。各模型使用同一批样本。${sampleSize(outcome.length, rows.length)}`,
    blockSummary(
      fit,
      blocks.map((b) => b.map(reportLabel)),
    ),
    ...fit.models.map(
      (model, i) => `### 模型 ${i + 1}\n\n${coefficientTable(model, names.map(reportLabel))}`,
    ),
    robustDiagnostics(fit.model, names.map(reportLabel)),
    '残差图展示最终模型的拟合值和原始残差。若散点呈弯曲或漏斗状，请检查线性与方差齐性假设。',
  ].join('\n\n')
  return { report, chart: residualChart(fit.model) }
}

const design = (covariates: number[], a: number, b: number[]) => [
  ...covariates,
  a,
  ...b,
  ...b.map((v) => v * a),
]

export function moderation(
  rows: DataRow[],
  { x, w, y, kind, reference, points, controls = [] }: ModerationOptions,
) {
  const categorical = kind === 'categorical'
  const numeric = [y, x, ...controls, ...(categorical ? [] : [w])]
  const valid = completeRows(rows, numeric, categorical ? [w] : [])
  const [outcome, predictor, ...others] = numericColumns(valid, numeric)
  const adjustment = others.slice(0, controls.length)
  const center = mean(predictor)
  const spread = std(predictor)
  const xc = predictor.map((v) => v - center)
  let moderator: number[][]
  let probes: { name: string; values: number[] }[]
  let terms: string[]
  let coding: string
  if (categorical) {
    const { labels, codes } = encodeGroups(valid, w, 30)
    const base = reference === undefined ? 0 : labels.indexOf(reference)
    if (base < 0) throw new Error('参照组在有效样本中不存在，请重新选择')
    const levels = labels.map((_, i) => i).filter((i) => i !== base)
    const encode = (i: number) => levels.map((j) => Number(j === i))
    moderator = codes.map(encode)
    probes = labels.map((name, i) => ({ name, values: encode(i) }))
    terms = levels.map((i) => `${w} = ${labels[i]}`)
    coding = `以“${reportLabel(labels[base])}”为参照组进行虚拟编码。`
  } else {
    const values = others[controls.length]
    const avg = mean(values)
    const sd = std(values)
    moderator = values.map((v) => [v - avg])
    probes = probePoints(values, points).map(({ name, value }) => ({ name, values: [value - avg] }))
    terms = [w]
    coding = `W 按均值 ${stat(avg)} 中心化，标准差为 ${stat(sd)}。`
  }
  const matrix = xc.map((a, i) =>
    design(
      adjustment.map((column) => column[i]),
      a,
      moderator[i],
    ),
  )
  const blocks = [
    ...(controls.length ? [controls] : []),
    [x, ...terms],
    terms.map((term) => `${x} × ${term}`),
  ].map((b) => b.map(reportLabel))
  const fit = new LinearRegressionSequential(
    matrix,
    outcome,
    blocks.map((b) => b.length),
  )
  const model = fit.model
  const critical = p2t(0.05, model.dfE)
  const means = adjustment.map((v) => mean(v))
  const slopes = probes.map(({ name, values }) => {
    // 对全部斜率作线性对比。保留 X 与交互项间的协方差。
    const contrast = design(
      controls.map(() => 0),
      1,
      values,
    ).map((v, j) => (j > controls.length && j <= controls.length + terms.length ? 0 : v))
    const b = contrast.reduce((sum, v, j) => sum + v * model.coefficients[j + 1], 0)
    const variance = model.slopeCovariance.reduce(
      (sum, row, i) => sum + contrast[i] * row.reduce((s, v, j) => s + v * contrast[j], 0),
      0,
    )
    const se = variance > 0 ? Math.sqrt(variance) : NaN
    const t = b / se
    const p = Number.isFinite(t) ? t2p(t, model.dfE) : NaN
    const predictions = [-spread, 0, spread].map((v) => model.calc(design(means, v, values)))
    return { name, b, se, t, p, low: b - critical * se, high: b + critical * se, predictions }
  })
  const chart: ReportChart = {
    title: '交互图',
    x,
    y: `预测 ${y}`,
    series: slopes.map(({ name, predictions }) => ({
      name,
      data: predictions.map<[number, number]>((v, i) => [center + (i - 1) * spread, v]),
    })),
  }
  const last = blocks.length - 1
  const interaction = fit.pChanges[last]
  const region = categorical
    ? undefined
    : johnsonNeyman(model, others[controls.length], controls.length)
  const report = [
    '## 调节效应分析',
    `X 为“${reportLabel(x)}”，W 为“${reportLabel(w)}”，Y 为“${reportLabel(y)}”。${sampleSize(valid.length, rows.length)}X 按均值 ${stat(center)} 中心化。${coding}`,
    blockSummary(fit, blocks),
    `交互项的联合检验 F(${terms.length}, ${model.dfE}) = ${stat(fit.fChanges[last])}，p = ${probability(interaction)}。${interaction >= 0.05 ? '未发现显著调节效应。各组斜率是否单独显著不能用于判定组间差异。' : ''}`,
    '### 最终模型',
    coefficientTable(model, blocks.flat()),
    '### 简单斜率',
    table(
      ['W 水平', 'B', 'SE', 't', 'p', '95% CI'],
      slopes.map((s) => [
        reportLabel(s.name),
        coefficient(s.b),
        coefficient(s.se),
        stat(s.t),
        probability(s.p),
        interval(s.low, s.high),
      ]),
    ),
    ...(categorical
      ? []
      : [region?.report ?? '模型完全拟合或协方差不可用，无法估计 Johnson–Neyman 区间。']),
    '### 交互图预测值',
    `X 取均值上下一个标准差及均值。${controls.length ? '控制变量固定在各自均值。' : ''}`,
    table(
      ['W 水平', ...[-spread, 0, spread].map((v) => `X = ${stat(center + v)}`)],
      slopes.map((s) => [reportLabel(s.name), ...s.predictions.map(stat)]),
    ),
  ].join('\n\n')
  return { report, chart, fit, slopes, region }
}

export function moderationReport(rows: DataRow[], options: ModerationOptions) {
  const { report, chart } = moderation(rows, options)
  return { report, chart }
}
