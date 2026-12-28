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
    if (new Set(variables).size !== variables.length) throw new Error('待检验变量有重复')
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
## 单样本 Kolmogorov–Smirnov 检验

${scope}${subject}的均值和标准差由样本估计。Lilliefors 校正，α = 0.05。

| ${labelTitle} | 样本量 | D | D 临界值 | 近似 p | 结论 |
| :---: | :---: | :---: | :---: | :---: | :---: |
${table.join('\n')}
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
## 峰度和偏度检验

${scope}检验${subject}的超额峰度和偏度是否为零。p 值采用大样本正态近似。

| ${labelTitle} | 样本量 | 超额峰度 | z | p | 偏度 | z | p |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
${table.join('\n')}
`
}

export function leveneReport(rows: DataRow[], values: SampleOptions) {
  const { data, labels, labelTitle, subject, scope } = samples(rows, values)
  const { center = 'mean' } = values
  // 用序号标识样本，保留用户的选择顺序或统一的分组顺序。
  const groups = data.flatMap((sample, i) => sample.map(() => i))
  const m = new LeveneTest(data.flat(), groups, center)
  return `
## Levene 方差齐性检验

${scope}比较${subject}的方差。

| 自由度 | F (w) | p |
| :---: | :---: | :---: |
| ${m.dfB}, ${m.dfW} | ${markS(m.w, m.p)} | ${markP(m.p)} |

### 描述统计

中心化数值为各观测值与本组${center === 'mean' ? '均值' : '中位数'}之差的绝对值。

| ${labelTitle} | 样本量 | 原始均值 | 原始中位数 | 中心化均值 | 中心化中位数 |
| :---: | :---: | :---: | :---: | :---: | :---: |
${labels.map((label, i) => `| ${label} | ${m.groupsCount[i]} | ${markS(m.groupsMeanR[i])} | ${markS(m.groupsMedianR[i])} | ${markS(m.groupsMeanC[i])} | ${markS(m.groupsMedianC[i])} |`).join('\n')}
`
}

function isConstant(column: number[]) {
  return column.every((value) => value === column[0])
}

export function oneLinearAnalysis(rows: DataRow[], values: OneLinearOptions) {
  if (values.x === values.y) throw new Error('自变量和因变量相同，请另选一列')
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
      notes: m.SSe === 0 ? ['模型完全拟合，残差方差为零，省略 t 检验和 F 检验。'] : [],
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
## 一元线性回归

x = “${x}”，y = “${y}”。${xData.length} 条完整记录， y = ${formatCoefficient(m.b0)} ${m.b1 < 0 ? '−' : '+'} ${formatCoefficient(Math.abs(m.b1))} × x。${m.SSe === 0 ? '模型完全拟合，残差方差为零，省略 t 检验和 F 检验。' : ''}

${pub.tableMarkdown(tables[0])}

### 方差分解

${pub.tableMarkdown(tables[1])}

### 描述统计

${pub.tableMarkdown(tables[2])}
`
  return { report, tables }
}

export function mediationAnalysis(rows: DataRow[], values: MediationOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { x, m, y, B } = values
  if (new Set([x, m, y]).size !== 3) throw new Error('有相同的变量，请为 X、M、Y 选择不同的列')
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
