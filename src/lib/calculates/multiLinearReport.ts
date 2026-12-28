import type { DataRow } from '../../types'
import { tx } from '../locale'
import { modelDetails } from '../publication/linear'
import * as pub from '../publication/table'
import {
  corr,
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
} from '../statistics'
import { formatCoefficient, markS } from '../utils'
import type { MultiLinearOptions } from './analysisOptions'
import { numericColumns } from './groups'
import { robustDiagnostics, parametersTable, residualChart } from './regressionReports'
import { reportLabel } from './reportLabel'

const selection = {
  'stepwise-fwd': {
    direction: 'forward',
    get label() {
      return tx('向前选择', 'Forward selection')
    },
  },
  'stepwise-bwd': {
    direction: 'backward',
    get label() {
      return tx('向后剔除', 'Backward elimination')
    },
  },
  'stepwise-both': {
    direction: 'both',
    get label() {
      return tx('双向选择', 'Bidirectional stepwise')
    },
  },
} as const

function sequenceTable(
  fit: LinearRegressionSequential,
  names: string[],
  sample: string,
): pub.ResultTable {
  return {
    id: 'comparison',
    title: '序列多元线性回归模型',
    sample,
    n: fit.model.dfT + 1,
    headers: ['模型', '参数', '模型 F', '模型 p', 'R²', '调整 R²', 'ΔR²', '增量 F', '增量 p'],
    rows: fit.models.map((m, i) => [
      i + 1,
      { kind: 'coefficients', values: [...m.coefficients] },
      pub.value(m.F, m.p),
      pub.probability(m.p),
      pub.value(m.r2),
      pub.value(m.r2adj),
      pub.value(fit.r2Changes[i]),
      pub.value(fit.fChanges[i], fit.pChanges[i]),
      pub.probability(fit.pChanges[i]),
    ]),
    notes: [
      'b0 为截距，b1 起按 ' +
        names.join('、') +
        ' 的顺序进入。每步与上一步比较，第一步与仅含截距的模型比较。',
    ],
  }
}

function fitRegression(
  method: MultiLinearOptions['method'],
  predictors: number[][],
  outcome: number[],
) {
  if (method === 'sequence') return new LinearRegressionSequential(predictors, outcome)
  if (method === 'standard') {
    try {
      return new LinearRegressionStandard(predictors, outcome)
    } catch (cause) {
      throw new Error('标准多元线性回归无法拟合，请检查自变量共线性及有效样本量', { cause })
    }
  }
  return new LinearRegressionStepwise(predictors, outcome, selection[method].direction)
}

function fitReport(rows: DataRow[], { x, y, method }: MultiLinearOptions) {
  if (!x.length) throw new Error('请选择自变量')
  if (x.includes(y) || new Set(x).size !== x.length) throw new Error('自变量和因变量有重复')
  const [outcome, ...samples] = numericColumns(rows, [y, ...x])
  if (outcome.length < x.length + 2)
    throw new Error(`残差自由度不足，至少需要 ${x.length + 2} 条完整记录`)
  if ([outcome, ...samples].some((sample) => sample.every((v) => v === sample[0]))) {
    throw new Error('变量缺少变异，无法进行多元线性回归')
  }
  const predictors = outcome.map((_, i) => samples.map((column) => column[i]))
  const fit = fitRegression(method, predictors, outcome)
  const sequence = fit instanceof LinearRegressionSequential
  const model = sequence ? fit.model : fit
  const title =
    method === 'standard'
      ? '标准多元线性回归'
      : method === 'sequence'
        ? '序列多元线性回归'
        : `逐步多元线性回归 (${selection[method].label})`
  const iv = x.map(reportLabel)
  const dv = reportLabel(y)
  const selected =
    model instanceof LinearRegressionStepwise ? model.selectedVariables : iv.map((_, i) => i)
  const excluded = iv.filter((_, i) => !selected.includes(i))
  const names = selected.map((index, i) => `“${iv[index]}” (x${i + 1})`)
  const included = selected.length
    ? `以${names.join('、')}预测“${dv}”`
    : `没有自变量入选，“${dv}”的最终模型仅含截距`
  const dropped = excluded.length
    ? `逐步回归剔除了${excluded.map((name) => `“${name}”`).join('、')}。`
    : ''
  // 时间戳等变量的基数过大时，用均值作原点，避免代入时相减损失一半以上的有效数字。
  const centered = selected.some(
    (j) => Math.abs(fit.ivMeans[j]) * Math.sqrt(Number.EPSILON) > fit.ivStds[j],
  )
  const equation = [
    formatCoefficient(centered ? fit.calc(fit.ivMeans) : model.coefficients[0]),
    ...selected.map((j, i) => {
      const slope = model.coefficients[i + 1]
      const origin = centered ? fit.ivMeans[j] : 0
      const term = origin
        ? `(x${i + 1} ${origin < 0 ? '+' : '−'} ${formatCoefficient(Math.abs(origin))})`
        : `x${i + 1}`
      return `${slope < 0 ? '−' : '+'} ${formatCoefficient(Math.abs(slope))} × ${term}`
    }),
  ].join(' ')
  const warning = model.SSe === 0 ? '\n\n> 模型完全拟合，标准误和检验结果以“—”标示。' : ''
  const hypothesis = selected.length
    ? `${selected.map((_, i) => `b${i + 1}`).join(' = ')} = 0`
    : '—'
  const sample =
    title +
    '。因变量为“' +
    y +
    '”。按所有候选变量的完整记录拟合。' +
    (excluded.length
      ? '未入选变量为' + x.filter((_, i) => !selected.includes(i)).join('、') + '。'
      : '')
  const n = outcome.length
  const parameters: pub.ResultTable = {
    id: 'model',
    title: '模型参数与检验',
    sample,
    n,
    headers: ['参数', 'B', '标准误', 'H₀', 'F 或 t', 'p', 'R²', '调整 R²'],
    rows: [
      [
        '模型',
        '—',
        '—',
        hypothesis,
        model.dfR ? pub.value(model.F, model.p) : '—',
        model.dfR ? pub.probability(model.p) : '—',
        pub.value(model.r2),
        pub.value(model.r2adj),
      ],
      ...model.coefficients.map((value, i) => [
        'b' + i + ' (' + (i === 0 ? '截距' : x[selected[i - 1]]) + ')',
        pub.estimate(value),
        model.SSe === 0 ? '—' : pub.estimate(model.standardErrors[i]),
        'b' + i + ' = 0',
        pub.value(model.tValues[i], model.pValues[i]),
        pub.probability(model.pValues[i]),
        '—',
        '—',
      ]),
    ],
    notes: ['模型行报告 F，参数行报告 t。', ...(warning ? [warning.replace(/^\s*> /, '')] : [])],
  }
  const details = modelDetails(model, sample)
  const summary: pub.ResultTable = {
    id: 'summary',
    title: '变量描述统计',
    sample,
    n,
    headers: ['变量', '均值', '标准差', '与Y相关系数'],
    rows: [
      ...x.map((name, i) => {
        const position = selected.indexOf(i)
        const label = position < 0 ? '已剔除' : 'x' + (position + 1)
        return [
          name + ' (' + label + ')',
          pub.value(fit.ivMeans[i]),
          pub.value(fit.ivStds[i]),
          pub.value(corr(samples[i], outcome)),
        ]
      }),
      [y + ' (y)', pub.value(fit.dvMean), pub.value(fit.dvStd), 1],
    ],
  }
  const comparison = sequence ? sequenceTable(fit, x, sample) : undefined
  const tables = [...(comparison ? [comparison] : []), parameters, details, summary]
  const table = sequence ? 2 : 1
  const report = `
## 1 ${title}

${outcome.length} 条完整记录，α = 0.05。${included}。${dropped}${warning}
${comparison ? '\n> 表 1 - 序列多元线性回归模型\n\n' + pub.tableMarkdown(comparison) + '\n\n## 2 最终模型\n' : ''}
最终模型为 y = ${equation}。${centered ? '为保留预测精度，方程按自变量均值中心化，参数表展示原始截距。' : ''}测定系数 R<sup>2</sup> 为 ${markS(model.r2)}，调整后测定系数 R<sup>2</sup><sub>adj</sub> 为 ${markS(model.r2adj)}。

> 表 ${table} - ${sequence ? '最终' : ''}模型参数

${pub.tableMarkdown(parameters)}

> 表 ${table + 1} - 模型细节

${pub.tableMarkdown(details)}

## ${table + 1} 变量描述统计

${pub.tableMarkdown(summary)}
`
  return { report, tables, sample, model, selected, predictors, outcome }
}

export function multiLinearAnalysis(rows: DataRow[], options: MultiLinearOptions) {
  const { report, tables, sample, model, selected, predictors, outcome } = fitReport(rows, options)
  if (!selected.length) return { report, tables }
  const final =
    model instanceof LinearRegressionStandard
      ? model
      : new LinearRegressionStandard(
          predictors.map((row) => selected.map((i) => row[i])),
          outcome,
        )
  const names = selected.map((i) => options.x[i])
  const estimates = parametersTable(final, names, sample)
  const diagnostics = robustDiagnostics(final, names, sample)
  return {
    tables: [...tables, estimates, ...diagnostics.tables],
    report:
      report + '\n## 最终模型诊断\n\n' + pub.tableMarkdown(estimates) + '\n\n' + diagnostics.report,
    chart: residualChart(final),
  }
}
