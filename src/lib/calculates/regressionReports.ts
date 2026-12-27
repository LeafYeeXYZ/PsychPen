import type { DataRow } from '../../types'
import * as pub from '../publication/table'
import { mean, std } from '../statistics/base'
import { p2t, t2p } from '../statistics/distribution'
import {
  LinearRegressionSequential,
  type LinearRegressionStandard,
} from '../statistics/regression/linear'
import { probability, sampleSize, stat, type ReportChart } from './analysisResult'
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

export function parametersTable(
  model: LinearRegressionStandard,
  names: string[],
  sample: string,
  order?: number,
): pub.ResultTable {
  const critical = p2t(0.05, model.dfE)
  const rows = model.coefficients.map((b, i) => {
    const j = i - 1,
      se = model.standardErrors[i],
      t = model.tValues[i],
      delta = critical * se
    const beta = i ? (b * model.ivStds[j]) / model.dvStd : NaN
    const partial = i ? t / Math.hypot(t, Math.sqrt(model.dfE)) : NaN
    const vif = i ? model.vif[j] : NaN
    return [
      i ? names[j] : '截距',
      pub.estimate(b),
      pub.estimate(se),
      pub.bounds(b - delta, b + delta),
      pub.value(beta),
      pub.value(t),
      pub.probability(model.pValues[i]),
      pub.value(partial),
      pub.value(beta / Math.sqrt(vif)),
      pub.value(1 / vif),
      pub.value(vif),
    ]
  })
  return {
    id: 'coef' + (order ?? ''),
    title: order ? '模型 ' + order + ' 回归系数' : '最终模型回归系数',
    sample,
    n: model.dfT + 1,
    confidence: 95,
    headers: [
      '变量',
      'B',
      'SE',
      'B 的 95% CI',
      'β',
      't',
      'p',
      '偏相关',
      '半偏相关',
      '容忍度',
      'VIF',
    ],
    rows,
    notes: model.SSe === 0 ? ['模型完全拟合，无法检验相应系数。'] : [],
  }
}

export function robustDiagnostics(
  model: LinearRegressionStandard,
  names: string[],
  sample: string,
) {
  const data = model.diagnostics()
  if (!data)
    return { report: '模型完全拟合或杠杆值接近 1，无法计算 HC3 与 Cook 距离。', tables: [] }
  const crit = p2t(0.05, model.dfE)
  const top = data.observations.toSorted((a, b) => b.cook - a.cook).slice(0, 10)
  const notes = [
    '系数和拟合值保持不变。稳健标准误采用 HC3，t 近似使用残差自由度 ' + model.dfE + '。',
    '按 Cook 距离从大到小显示至多 10 条。序号为筛选后完整样本中的顺序，从 1 开始。请核查记录与模型设定，避免仅凭排名剔除被试。',
  ]
  const n = model.dfT + 1
  const tables: pub.ResultTable[] = [
    {
      id: 'hc3',
      title: 'HC3 异方差稳健推断',
      sample,
      n,
      confidence: 95,
      notes: [notes[0]],
      headers: ['变量', 'B', 'HC3 SE', '95% CI', 't', 'p'],
      rows: data.errors.map((se, i) => {
        const b = model.coefficients[i],
          t = se > 0 ? b / se : NaN
        return [
          i ? names[i - 1] : '截距',
          pub.estimate(b),
          pub.estimate(se),
          pub.bounds(b - crit * se, b + crit * se),
          pub.value(t),
          pub.probability(Number.isFinite(t) ? t2p(Math.abs(t), model.dfE) : NaN),
        ]
      }),
    },
    {
      id: 'influence',
      title: '影响点诊断',
      sample,
      n,
      notes: [notes[1]],
      headers: ['完整样本序号', '杠杆值', '残差', 'Cook 距离'],
      rows: top.map((o) => [o.row, pub.value(o.h), pub.estimate(o.residual), pub.estimate(o.cook)]),
    },
  ]
  const report = tables
    .flatMap((t, i) => ['### ' + t.title, notes[i], pub.tableMarkdown(t)])
    .join('\n\n')
  return { report, tables }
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

export function blockTable(
  fit: LinearRegressionSequential,
  blocks: string[][],
  sample: string,
): pub.ResultTable {
  const notes = ['每步与上一步比较，第一步与仅含截距的模型比较。增量 f² = ΔR² / (1 − 本步 R²)。']
  if (fit.model.SSe === 0) notes.push('模型完全拟合，无法检验相应系数和增量，相关统计量用“—”标示。')
  return {
    id: 'comparison',
    title: '模型比较与增量检验',
    sample,
    n: fit.model.dfT + 1,
    notes,
    headers: [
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
    rows: fit.models.map((m, i) => [
      i + 1,
      blocks[i].join('、'),
      pub.value(m.r2),
      pub.value(m.r2adj),
      pub.value(m.F),
      pub.probability(m.p),
      pub.value(fit.r2Changes[i]),
      blocks[i].length,
      m.dfE,
      pub.value(fit.fChanges[i]),
      pub.probability(fit.pChanges[i]),
      m.r2 < 1 ? pub.value(fit.r2Changes[i] / (1 - m.r2)) : '—',
    ]),
  }
}
function blockSummary(summary: pub.ResultTable) {
  return [pub.tableMarkdown(summary), ...(summary.notes ?? [])].join('\n\n')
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
  const sample = '因变量为“' + y + '”。各模型使用所有变量均有效的同一批样本。'
  const comparison = blockTable(fit, blocks, sample)
  const estimates = fit.models.map((m, i) => parametersTable(m, names, sample, i + 1))
  const diagnostics = robustDiagnostics(fit.model, names, sample)
  const tables = [comparison, ...estimates, ...diagnostics.tables]
  const report = [
    '## 分块回归',
    `因变量为“${reportLabel(y)}”。各模型使用同一批样本。${sampleSize(outcome.length, rows.length)}`,
    blockSummary(comparison),
    ...estimates.map((t, i) => '### 模型 ' + (i + 1) + '\n\n' + pub.tableMarkdown(t)),
    diagnostics.report,
    '残差图展示最终模型的拟合值和原始残差。若散点呈弯曲或漏斗状，请检查线性与方差齐性假设。',
  ].join('\n\n')
  return { report, tables, chart: residualChart(fit.model) }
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
  ]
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
  const sample =
    '完整记录。X = ' +
    x +
    '，W = ' +
    w +
    '，Y = ' +
    y +
    '。X 按均值中心化。' +
    (categorical ? '参照组为“' + (reference ?? probes[0].name) + '”。' : 'W 按均值中心化。') +
    (controls.length ? '控制 ' + controls.join('、') + '。' : '')
  const tables: pub.ResultTable[] = [
    blockTable(fit, blocks, sample),
    parametersTable(model, blocks.flat(), sample),
    {
      id: 'slopes',
      title: '简单斜率',
      sample,
      n: valid.length,
      confidence: 95,
      headers: ['W 水平', 'B', 'SE', 't', 'p', '95% CI'],
      rows: slopes.map((s) => [
        s.name,
        pub.estimate(s.b),
        pub.estimate(s.se),
        pub.value(s.t),
        pub.probability(s.p),
        pub.bounds(s.low, s.high),
      ]),
    },
    {
      id: 'predictions',
      title: '交互图预测值',
      sample,
      n: valid.length,
      headers: [
        'W 水平',
        ...[-spread, 0, spread].map((v) => 'X = ' + Number((center + v).toPrecision(6))),
      ],
      rows: slopes.map((s) => [s.name, ...s.predictions.map((v) => pub.value(v))]),
      notes: [
        'X 取均值上下一个标准差及均值。' + (controls.length ? '控制变量固定在各自均值。' : ''),
      ],
    },
  ]
  const report = [
    '## 调节效应分析',
    `X 为“${reportLabel(x)}”，W 为“${reportLabel(w)}”，Y 为“${reportLabel(y)}”。${sampleSize(valid.length, rows.length)}X 按均值 ${stat(center)} 中心化。${coding}`,
    blockSummary(tables[0]),
    `交互项的联合检验 F(${terms.length}, ${model.dfE}) = ${stat(fit.fChanges[last])}，p = ${probability(interaction)}。${interaction >= 0.05 ? '未发现显著调节效应。各组斜率是否单独显著不能用于判定组间差异。' : ''}`,
    '### 最终模型',
    pub.tableMarkdown(tables[1]),
    '### 简单斜率',
    pub.tableMarkdown(tables[2]),
    ...(categorical
      ? []
      : [region?.report ?? '模型完全拟合或协方差不可用，无法估计 Johnson–Neyman 区间。']),
    '### 交互图预测值',
    `X 取均值上下一个标准差及均值。${controls.length ? '控制变量固定在各自均值。' : ''}`,
    pub.tableMarkdown(tables[3]),
  ].join('\n\n')
  return { report, tables, chart, fit, slopes, region }
}

export function moderationReport(rows: DataRow[], options: ModerationOptions) {
  const { report, chart, tables } = moderation(rows, options)
  return { report, chart, tables }
}
