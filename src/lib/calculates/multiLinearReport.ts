import type { DataRow } from '../../types'
import {
  corr,
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
} from '../statistics'
import { formatCoefficient, markCoefficient, markP, markS } from '../utils'
import type { MultiLinearOptions } from './analysisOptions'
import { numericColumns } from './groups'
import { robustDiagnostics, coefficientTable, residualChart } from './regressionReports'
import { reportLabel } from './reportLabel'

const selection = {
  'stepwise-fwd': { direction: 'forward', label: '向前选择' },
  'stepwise-bwd': { direction: 'backward', label: '向后剔除' },
  'stepwise-both': { direction: 'both', label: '双向选择' },
} as const

function coefficients(values: number[]) {
  return values
    .map((value, i) => `b${i} = ${markCoefficient(value)}${i === 0 ? ' (截距)' : ''}`)
    .join('<br />')
}

function testCells(statistic: number, p: number, label = '') {
  return Number.isNaN(p) ? '— | —' : `${label}${markS(statistic, p)} | ${markP(p)}`
}

function sequenceTable(fit: LinearRegressionSequential) {
  return `
> 表 1 - 序列多元线性回归模型

| 模型 | 参数 | F<sub>model</sub> | p<sub>model</sub> | R<sup>2</sup> | 调整后R<sup>2</sup> | R<sup>2</sup>变化量 | F<sub>inc</sub> | p<sub>inc</sub> |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${fit.models.map((model, i) => `| 模型 ${i + 1} | ${coefficients(model.coefficients)} | ${testCells(model.F, model.p)} | ${markS(model.r2)} | ${markS(model.r2adj)} | ${markS(fit.r2Changes[i])} | ${testCells(fit.fChanges[i], fit.pChanges[i])} |`).join('\n')}

## 2 最终模型
`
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
  if (x.includes(y) || new Set(x).size !== x.length) throw new Error('自变量和因变量不能重复')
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
  const warning =
    model.SSe === 0
      ? '\n\n> 模型已完全拟合，残差为零或仅含舍入误差。此时无法可靠估计标准误或进行 t 检验和 F 检验，相应结果用“—”标示。'
      : ''
  const hypothesis = selected.length
    ? `${selected.map((_, i) => `b${i + 1}`).join(' = ')} = 0`
    : '—'
  const parameters = model.coefficients.map((value, i) => {
    const name = i === 0 ? '截距' : iv[selected[i - 1]]
    const se = model.SSe === 0 ? '—' : markCoefficient(model.standardErrors[i])
    return `| b${i} (${name}) | ${markCoefficient(value)} | ${se} | b${i} = 0 | ${testCells(model.tValues[i], model.pValues[i], 't = ')} |`
  })
  const summary = iv.map((name, i) => {
    const position = selected.indexOf(i)
    const label = position < 0 ? '已剔除' : `x${position + 1}`
    return `| ${name} (${label}) | ${markS(fit.ivMeans[i])} | ${markS(fit.ivStds[i])} | ${markS(corr(samples[i], outcome))} |`
  })
  const table = sequence ? 2 : 1
  const report = `
## 1 ${title}

分析使用 ${outcome.length} 条完整记录，显著性水平 α = 0.05。${included}。${dropped}${warning}
${sequence ? sequenceTable(fit) : ''}
最终模型为 y = ${equation}。${centered ? '为保留预测精度，方程按自变量均值中心化，参数表展示原始截距。' : ''}测定系数 R<sup>2</sup> 为 ${markS(model.r2)}，调整后测定系数 R<sup>2</sup><sub>adj</sub> 为 ${markS(model.r2adj)}。

> 表 ${table} - ${sequence ? '最终' : ''}模型参数

| 参数 | 值 | 标准误 | H<sub>0</sub> | 统计量 | 显著性 |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 模型 | ${coefficients(model.coefficients)} | — | ${hypothesis} | ${model.dfR ? testCells(model.F, model.p, 'F = ') : '— | —'} |
${parameters.join('\n')}

> 表 ${table + 1} - 模型细节

| 误差项 | 自由度 (df) | 平方和 (SS) | 均方 (MS) |
| :---: | :---: | :---: | :---: |
| 总和 (T) | ${model.dfT} | ${markS(model.SSt)} | ${markS(model.SSt / model.dfT)} |
| 回归 (R) | ${model.dfR} | ${markS(model.SSr)} | ${model.dfR ? markS(model.SSr / model.dfR) : '—'} |
| 残差 (E) | ${model.dfE} | ${markS(model.SSe)} | ${markS(model.SSe / model.dfE)} |

## ${table + 1} 描述统计

> 表 ${table + 2} - 变量描述统计

| 变量 | 均值 | 标准差 | 与Y相关系数 |
| :---: | :---: | :---: | :---: |
${summary.join('\n')}
| ${dv} (y) | ${markS(fit.dvMean)} | ${markS(fit.dvStd)} | 1 |
`
  return { report, model, selected, predictors, outcome, iv }
}

export function multiLinearReport(rows: DataRow[], options: MultiLinearOptions) {
  return fitReport(rows, options).report
}

export function multiLinearAnalysis(rows: DataRow[], options: MultiLinearOptions) {
  const { report, model, selected, predictors, outcome, iv } = fitReport(rows, options)
  if (!selected.length) return report
  const final =
    model instanceof LinearRegressionStandard
      ? model
      : new LinearRegressionStandard(
          predictors.map((row) => selected.map((i) => row[i])),
          outcome,
        )
  return {
    report:
      report +
      '\n## 最终模型诊断\n\n' +
      coefficientTable(
        final,
        selected.map((i) => iv[i]),
      ) +
      '\n\n' +
      robustDiagnostics(
        final,
        selected.map((i) => iv[i]),
      ),
    chart: residualChart(final),
  }
}
