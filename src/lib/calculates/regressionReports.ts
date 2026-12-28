import type { DataRow } from '../../types'
import { tx } from '../locale'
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

type BlockOptions = { blocks: string[][]; y: string }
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
      i ? names[j] : tx('截距', 'Intercept'),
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
    title: order
      ? tx('模型 {0} 回归系数', 'Regression coefficients · Model {0}', order)
      : tx('最终模型回归系数', 'Final model coefficients'),
    sample,
    n: model.dfT + 1,
    confidence: 95,
    headers: [
      tx('变量', 'Variable'),
      'B',
      'SE',
      tx('B 的 95% CI', '95% CI for B'),
      'β',
      't',
      'p',
      tx('偏相关', 'Partial correlation'),
      tx('半偏相关', 'Semipartial correlation'),
      tx('容忍度', 'Tolerance'),
      'VIF',
    ],
    rows,
    notes:
      model.SSe === 0
        ? [
            tx(
              '模型完全拟合，无法检验相应系数。',
              'Perfect fit. Coefficient tests are unavailable.',
            ),
          ]
        : [],
  }
}

export function robustDiagnostics(
  model: LinearRegressionStandard,
  names: string[],
  sample: string,
) {
  const data = model.diagnostics()
  if (!data)
    return {
      report: tx(
        '模型完全拟合或杠杆值接近 1，无法计算 HC3 与 Cook 距离。',
        'Perfect fit or leverage near 1 precludes HC3 estimates and Cook’s distances.',
      ),
      tables: [],
    }
  const crit = p2t(0.05, model.dfE)
  const top = data.observations.toSorted((a, b) => b.cook - a.cook).slice(0, 10)
  const notes = [
    tx(
      '采用 HC3 稳健标准误，t 近似使用残差自由度 {0}。',
      'HC3 robust standard errors. The t approximation uses {0} residual degrees of freedom.',
      model.dfE,
    ),
    tx(
      '按 Cook 距离降序列出前 {0} 条。序号从筛选后的首条完整记录算起。',
      'Top {0} cases by Cook’s distance. Indices start at the first complete case after filtering.',
      top.length,
    ),
  ]
  const n = model.dfT + 1
  const tables: pub.ResultTable[] = [
    {
      id: 'hc3',
      title: tx('HC3 异方差稳健推断', 'HC3 heteroskedasticity-robust inference'),
      sample,
      n,
      confidence: 95,
      notes: [notes[0]],
      headers: [tx('变量', 'Variable'), 'B', 'HC3 SE', '95% CI', 't', 'p'],
      rows: data.errors.map((se, i) => {
        const b = model.coefficients[i],
          t = se > 0 ? b / se : NaN
        return [
          i ? names[i - 1] : tx('截距', 'Intercept'),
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
      title: tx('影响点诊断', 'Influence diagnostics'),
      sample,
      n,
      notes: [notes[1]],
      headers: [
        tx('完整样本序号', 'Complete-case index'),
        tx('杠杆值', 'Leverage'),
        tx('残差', 'Residual'),
        tx('Cook 距离', 'Cook’s distance'),
      ],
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
    title: tx('残差图', 'Residual plot'),
    x: tx('拟合值', 'Fitted value'),
    y: tx('残差', 'Residual'),
    series: [
      { name: tx('残差', 'Residual'), data, scatter: true },
      {
        name: tx('零线', 'Zero line'),
        data: [
          [data.reduce((v, [f]) => Math.min(v, f), Infinity), 0],
          [data.reduce((v, [f]) => Math.max(v, f), -Infinity), 0],
        ],
      },
    ],
  }
}

function blockTable(
  fit: LinearRegressionSequential,
  blocks: string[][],
  sample: string,
): pub.ResultTable {
  const notes = [
    tx(
      '每步与上一步比较，第一步与仅含截距的模型比较。增量 f² = ΔR² / (1 − 本步 R²)。',
      'Each step compares with the previous model, starting with the intercept-only model. Incremental f² = ΔR² / (1 − current R²).',
    ),
  ]
  if (fit.model.SSe === 0)
    notes.push(
      tx(
        '模型完全拟合，无法检验相应系数和增量，相关统计量用“—”标示。',
        'Perfect fit. A dash marks unavailable tests of coefficients or increments.',
      ),
    )
  return {
    id: 'comparison',
    title: tx('模型比较与增量检验', 'Model comparisons and change tests'),
    sample,
    n: fit.model.dfT + 1,
    notes,
    headers: [
      tx('模型', 'Model'),
      tx('本步加入', 'Added predictors'),
      'R²',
      tx('调整 R²', 'Adjusted R²'),
      'F',
      'p',
      'ΔR²',
      'Δdf',
      tx('残差 df', 'Residual df'),
      tx('增量 F', 'F change'),
      tx('增量 p', 'p for change'),
      tx('增量 f²', 'Incremental f²'),
    ],
    rows: fit.models.map((m, i) => [
      i + 1,
      blocks[i].join(tx('、', ', ')),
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
  if (!blocks.length || blocks.some((b) => !b?.length))
    throw new Error(tx('请为每个区块选择自变量', 'Select predictors for each block.'))
  const names = blocks.flat()
  uniqueVariables([y, ...names])
  const [outcome, ...columns] = numericColumns(rows, [y, ...names])
  const fit = new LinearRegressionSequential(
    outcome.map((_, i) => columns.map((c) => c[i])),
    outcome,
    blocks.map((b) => b.length),
  )
  const sample = tx(
    '因变量为“{0}”。各模型使用所有变量均有效的同一批样本。',
    'Outcome: “{0}”. All models use the same complete cases across variables.',
    y,
  )
  const comparison = blockTable(fit, blocks, sample)
  const estimates = fit.models.map((m, i) => parametersTable(m, names, sample, i + 1))
  const diagnostics = robustDiagnostics(fit.model, names, sample)
  const tables = [comparison, ...estimates, ...diagnostics.tables]
  const report = [
    tx('## 分块回归', '## Hierarchical regression'),
    tx(
      '因变量为“{0}”。各模型使用同一批样本。{1}',
      'Outcome: “{0}”. All models use the same cases. {1}',
      reportLabel(y),
      sampleSize(outcome.length, rows.length),
    ),
    blockSummary(comparison),
    ...estimates.map((t, i) =>
      tx('### 模型 {0}\n\n{1}', '### Model {0}\n\n{1}', i + 1, pub.tableMarkdown(t)),
    ),
    diagnostics.report,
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
    if (base < 0)
      throw new Error(
        tx(
          '参照组在有效样本中不存在，请重新选择',
          'Select a reference group present in the valid sample.',
        ),
      )
    const levels = labels.map((_, i) => i).filter((i) => i !== base)
    const encode = (i: number) => levels.map((j) => Number(j === i))
    moderator = codes.map(encode)
    probes = labels.map((name, i) => ({ name, values: encode(i) }))
    terms = levels.map((i) => `${w} = ${labels[i]}`)
    coding = tx(
      '以“{0}”为参照组进行虚拟编码。',
      'Dummy coding uses “{0}” as the reference.',
      reportLabel(labels[base]),
    )
  } else {
    const values = others[controls.length]
    const avg = mean(values)
    const sd = std(values)
    moderator = values.map((v) => [v - avg])
    probes = probePoints(values, points).map(({ name, value }) => ({ name, values: [value - avg] }))
    terms = [w]
    coding = tx(
      'W 按均值 {0} 中心化，标准差为 {1}。',
      'W is centered at {0} (SD = {1}).',
      stat(avg),
      stat(sd),
    )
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
    title: tx('交互图', 'Interaction plot'),
    x,
    y: tx('预测 {0}', 'Predicted {0}', y),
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
  const sample = tx(
    '完整记录。X = {0}，W = {1}，Y = {2}。X 按均值中心化。{3}{4}',
    'Complete cases. X = {0}, W = {1}, Y = {2}. X is mean-centered. {3}{4}',
    x,
    w,
    y,
    categorical
      ? tx('参照组为“{0}”。', 'Reference group: “{0}”.', reference ?? probes[0].name)
      : tx('W 按均值中心化。', 'W is mean-centered.'),
    controls.length ? tx('控制 {0}。', ' Adjusted for {0}.', controls.join(tx('、', ', '))) : '',
  )
  const tables: pub.ResultTable[] = [
    blockTable(fit, blocks, sample),
    parametersTable(model, blocks.flat(), sample),
    {
      id: 'slopes',
      title: tx('简单斜率', 'Simple slopes'),
      sample,
      n: valid.length,
      confidence: 95,
      headers: [tx('W 水平', 'Level of W'), 'B', 'SE', 't', 'p', '95% CI'],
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
      title: tx('交互图预测值', 'Predictions for the interaction plot'),
      sample,
      n: valid.length,
      headers: [
        tx('W 水平', 'Level of W'),
        ...[-spread, 0, spread].map((v) => 'X = ' + Number((center + v).toPrecision(6))),
      ],
      rows: slopes.map((s) => [s.name, ...s.predictions.map((v) => pub.value(v))]),
      notes: [
        tx(
          'X 取均值上下一个标准差及均值。{0}',
          'X is evaluated at its mean and ±1 SD.{0}',
          controls.length
            ? tx('控制变量固定在各自均值。', ' Covariates are held at their means.')
            : '',
        ),
      ],
    },
  ]
  const report = [
    tx('## 调节效应分析', '## Moderation analysis'),
    tx(
      'X 为“{0}”，W 为“{1}”，Y 为“{2}”。{3}X 按均值 {4} 中心化。{5}',
      'X = “{0}”, W = “{1}”, Y = “{2}”. {3}X is centered at {4}. {5}',
      reportLabel(x),
      reportLabel(w),
      reportLabel(y),
      sampleSize(valid.length, rows.length),
      stat(center),
      coding,
    ),
    blockSummary(tables[0]),
    tx(
      '交互项的联合检验 F({0}, {1}) = {2}，p = {3}。{4}',
      'Joint interaction test: F({0}, {1}) = {2}, p = {3}.{4}',
      terms.length,
      model.dfE,
      stat(fit.fChanges[last]),
      probability(interaction),
      interaction >= 0.05 ? tx('调节效应不显著。', ' The interaction is nonsignificant.') : '',
    ),
    tx('### 最终模型', '### Final model'),
    pub.tableMarkdown(tables[1]),
    tx('### 简单斜率', '### Simple slopes'),
    pub.tableMarkdown(tables[2]),
    ...(categorical
      ? []
      : [
          region?.report ??
            tx(
              '模型完全拟合或协方差不可用，无法估计 Johnson–Neyman 区间。',
              'Perfect fit or missing covariance precludes Johnson–Neyman intervals.',
            ),
        ]),
    tx('### 交互图预测值', '### Predictions for the interaction plot'),
    tx(
      'X 取均值上下一个标准差及均值。{0}',
      'X is evaluated at its mean and ±1 SD.{0}',
      controls.length ? tx('控制变量固定在各自均值。', ' Covariates are held at their means.') : '',
    ),
    pub.tableMarkdown(tables[3]),
  ].join('\n\n')
  return { report, tables, chart, fit, slopes, region }
}

export function moderationReport(rows: DataRow[], options: ModerationOptions) {
  const { report, chart, tables } = moderation(rows, options)
  return { report, chart, tables }
}
