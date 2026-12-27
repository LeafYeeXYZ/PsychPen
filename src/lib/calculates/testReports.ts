import type { DataRow } from '../../types'
import { modelDetails } from '../publication/linear'
import * as pub from '../publication/table'
import {
  KurtosisTest,
  LeveneTest,
  LinearRegressionOne,
  OneSampleKSTest,
  SkewnessTest,
} from '../statistics'
import { formatCoefficient, markP, markS } from '../utils'
import { numericColumns, splitGroups } from './groups'
import type { MediationInput } from './mediationReport'
import { reportLabel } from './reportLabel'
import { runMediation } from './runMediation'

export type SampleOptions = {
  type: 'paired' | 'independent'
  variables?: string[]
  variable?: string
  group?: string
  center?: 'mean' | 'median'
}
export type OneLinearOptions = { x: string; y: string }
export type MediationOptions = Pick<MediationInput, 'x' | 'm' | 'y' | 'B' | 'seed'>

/** 正态性和方差齐性检验按列分别剔除缺失值，回归和中介模型才要求完整行。 */
function samples(rows: DataRow[], { type, variable, group, variables }: SampleOptions) {
  if (type === 'paired') {
    if (!variables?.length) throw new Error('请选择变量')
    if (new Set(variables).size !== variables.length) throw new Error('待检验变量不能重复')
    return {
      labels: variables.map(reportLabel),
      data: variables.map((name) => numericColumns(rows, [name])[0]),
      labelTitle: '变量',
      scope: '',
      subject: '各变量',
    }
  }
  if (!variable || !group) throw new Error('请选择数据变量和分组变量')
  if (variable === group) throw new Error('请使用不同的数据变量和分组变量')
  const { groups, data } = splitGroups(rows, variable, group)
  return {
    labels: groups.map(reportLabel),
    data,
    labelTitle: '组别',
    scope: `按“${reportLabel(group)}”分组，`,
    subject: `各组的“${reportLabel(variable)}”`,
  }
}

export function ksReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  const table = data.map((sample, i) => {
    const m = new OneSampleKSTest(sample)
    return `| ${labels[i]} | ${m.count} | ${markS(m.d)} | ${markS(m.decide)} | ${markP(m.p)} | ${m.rejected ? '拒绝' : '未拒绝'}正态性假设 |`
  })
  return `
## 1 单样本 Kolmogorov-Smirnov 检验

${scope}分别对${subject}进行正态性检验。正态分布的均值和标准差由样本估计，采用 Lilliefors 校正，显著性水平 α = 0.05。

> 表 1 - 正态性检验结果

| ${labelTitle} | 样本量 | D | D 临界值 | 近似 p | 结论 |
| :---: | :---: | :---: | :---: | :---: | :---: |
${table.join('\n')}

未拒绝原假设表示当前证据不足。请结合样本量、直方图和 Q-Q 图判断偏离程度。
`
}

export function kurtosisReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  const table = data.map((sample, i) => {
    const k = new KurtosisTest(sample)
    const s = new SkewnessTest(sample)
    return `| ${labels[i]} | ${sample.length} | ${markS(k.kurtosis)} | ${markS(k.z, k.p)} | ${markP(k.p)} | ${markS(s.skewness)} | ${markS(s.z, s.p)} | ${markP(s.p)} |`
  })
  return `
## 1 峰度和偏度检验

${scope}分别对${subject}进行峰度和偏度检验。原假设分别为超额峰度等于零、偏度等于零。显著性水平 α = 0.05。

> 表 1 - 峰度和偏度检验结果

| ${labelTitle} | 样本量 | 超额峰度 | z | p | 偏度 | z | p |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${table.join('\n')}

p 值采用大样本正态近似。偏度描述分布的不对称性，超额峰度反映相对于正态分布的尾部特征。请结合样本量与分布图解读。
`
}

export function leveneReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  const { center = 'mean' } = values
  // 用序号标识样本，保留用户的选择顺序或统一的分组顺序。
  const groups = data.flatMap((sample, i) => sample.map(() => i))
  const m = new LeveneTest(data.flat(), groups, center)
  return `
## 1 Levene 检验

${scope}比较${subject}的方差。原假设（H<sub>0</sub>）为各${labelTitle}的方差相等。

> 表 1 - Levene 检验结果

| 自由度 | F (w) | p |
| :---: | :---: | :---: |
| ${m.dfB}, ${m.dfW} | ${markS(m.w, m.p)} | ${markP(m.p)} |

## 2 描述统计

中心化数值为各观测值与本组${center === 'mean' ? '均值' : '中位数'}之差的绝对值。

> 表 2 - 描述统计结果

| ${labelTitle} | 样本量 | 原始均值 | 原始中位数 | 中心化均值 | 中心化中位数 |
| :---: | :---: | :---: | :---: | :---: | :---: |
${labels.map((label, i) => `| ${label} | ${m.groupsCount[i]} | ${markS(m.groupsMeanR[i])} | ${markS(m.groupsMedianR[i])} | ${markS(m.groupsMeanC[i])} | ${markS(m.groupsMedianC[i])} |`).join('\n')}
`
}

function isConstant(column: number[]) {
  return column.every((value) => value === column[0])
}

export function oneLinearReport(rows: DataRow[], values: OneLinearOptions) {
  return oneLinearAnalysis(rows, values).report
}
export function oneLinearAnalysis(rows: DataRow[], values: OneLinearOptions) {
  if (values.x === values.y) throw new Error('自变量和因变量不能相同')
  const [xData, yData] = numericColumns(rows, [values.x, values.y])
  if (xData.length < 3) throw new Error('一元线性回归至少需要三条完整记录')
  if (isConstant(xData) || isConstant(yData))
    throw new Error('自变量或因变量缺少变异，无法检验回归模型')
  const m = new LinearRegressionOne(xData, yData)
  const x = reportLabel(values.x)
  const y = reportLabel(values.y)
  const sample = '用“' + values.x + '”预测“' + values.y + '”，两列均有效。'
  const n = xData.length
  const tables: pub.ResultTable[] = [
    {
      id: 'model',
      title: '一元线性回归模型',
      sample,
      n,
      headers: ['a (截距)', 'b (斜率)', 'F', 't', 'p', '测定系数 (R²)'],
      rows: [
        [
          pub.estimate(m.b0),
          pub.estimate(m.b1),
          pub.value(m.F, m.p, '(无)'),
          pub.value(m.t, m.p, '(无)'),
          pub.probability(m.p, '(无)'),
          pub.value(m.r2),
        ],
      ],
      notes: m.SSe === 0 ? ['模型完全拟合，残差方差为零，无法进行 t 检验和 F 检验。'] : [],
    },
    modelDetails(m, sample),
    {
      id: 'summary',
      title: '回归变量描述统计',
      sample,
      n,
      headers: ['变量', '均值', '标准差'],
      rows: [
        [values.x, pub.value(m.xMean), pub.value(m.xStd)],
        [values.y, pub.value(m.yMean), pub.value(m.yStd)],
      ],
    },
  ]
  const report = `
## 1 一元线性回归

对自变量（x）“${x}”和因变量（y）“${y}”进行一元线性回归分析，共 ${xData.length} 条完整记录。原假设（H<sub>0</sub>）为斜率等于 0，显著性水平 α = 0.05。最终模型为 y = ${formatCoefficient(m.b0)} ${m.b1 < 0 ? '−' : '+'} ${formatCoefficient(Math.abs(m.b1))} × x。${m.SSe === 0 ? '模型完全拟合，残差方差为零，无法进行 t 检验和 F 检验。' : ''}

> 表 1 - 一元线性回归模型

${pub.tableMarkdown(tables[0])}

> 表 2 - 模型细节

${pub.tableMarkdown(tables[1])}

## 2 描述统计

> 表 3 - 描述统计

${pub.tableMarkdown(tables[2])}
`
  return { report, tables }
}

export function mediationReport(rows: DataRow[], values: MediationOptions, signal: AbortSignal) {
  return mediationAnalysis(rows, values, signal).then((output) => output.report)
}
export function mediationAnalysis(rows: DataRow[], values: MediationOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { x, m, y, B } = values
  if (new Set([x, m, y]).size !== 3) throw new Error('自变量、中介变量、因变量不能相同')
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new Error('Bootstrap 抽样次数须为 100 到 100000 之间的整数')
  const [xData, mData, yData] = numericColumns(rows, [x, m, y])
  if (xData.length < 4) throw new Error('中介模型至少需要四行完整记录')
  if ([xData, mData, yData].some(isConstant))
    throw new Error('自变量、中介变量或因变量缺少变异，无法估计中介模型')
  return runMediation(
    { x, m, y, B, seed: values.seed, xData, mData, yData, N: xData.length },
    signal,
  )
}
