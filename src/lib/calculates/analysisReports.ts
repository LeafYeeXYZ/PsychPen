import type { DataRow } from '../../types'
import * as pub from '../publication/table'
import {
  max,
  mean,
  min,
  mode,
  OneWayAnova,
  PearsonCorrTest,
  pearsonSample,
  PeerAnova,
  quantile,
  range,
  std,
  sum,
  vari,
} from '../statistics'
import { markBonferroniP, markP, markS } from '../utils'
import { adjust, correlationCorrections } from './adjust'
import {
  metricLabels,
  type DescriptionOptions,
  type Metric,
  type OneWayAnovaOptions,
  type PearsonOptions,
  type PeerAnovaOptions,
} from './analysisOptions'
import { checkPairCount, numericColumns, splitGroups } from './groups'
import { reportLabel } from './reportLabel'

export { multiLinearReport } from './multiLinearReport'

const metrics: Record<Metric, (rows: number[]) => number | undefined> = {
  count: (rows) => rows.length,
  unique: (rows) => new Set(rows).size,
  total: sum,
  mean,
  std: (rows) => (rows.length > 1 ? std(rows) : undefined),
  variance: (rows) => (rows.length > 1 ? vari(rows) : undefined),
  median: (sorted) => quantile(sorted, 0.5, true),
  q1: (sorted) => quantile(sorted, 0.25, true),
  q2: (sorted) => quantile(sorted, 0.5, true),
  q3: (sorted) => quantile(sorted, 0.75, true),
  mode,
  min,
  max,
  range,
}

function describeSample(sample: number[], statistic: Metric[]) {
  let sorted: number[] | undefined
  return statistic.map((key) => {
    // 同一列的中位数和分位数只排序一次。其余统计量沿用原行顺序。
    const values =
      key === 'median' || key === 'q1' || key === 'q2' || key === 'q3'
        ? (sorted ??= sample.toSorted((a, b) => a - b))
        : sample
    const value = values.length ? metrics[key](values) : undefined
    return key === 'count' || key === 'unique' ? (value ?? 0) : pub.value(value, undefined, '(无)')
  })
}

export function descriptionReport(rows: DataRow[], options: DescriptionOptions) {
  return descriptionAnalysis(rows, options).report
}
export function descriptionAnalysis(rows: DataRow[], options: DescriptionOptions) {
  const { type, variable, group, variables, statistic } = options
  if (!statistic.length) throw new Error('请选择描述统计量')
  if (new Set(statistic).size !== statistic.length) throw new Error('描述统计量不能重复')
  let summary: string
  let labels: string[]
  let samples: number[][]
  if (type === 'peer') {
    if (!variables?.length) throw new Error('请选择变量')
    if (new Set(variables).size !== variables.length) throw new Error('变量不能重复')
    labels = variables
    samples = labels.map((name) =>
      rows.map((row) => row[name]).filter((v) => typeof v === 'number'),
    )
    summary = '各变量分别使用自身的有效数值记录。'
  } else {
    if (!variable || !group) throw new Error('请选择数据变量和分组变量')
    if (variable === group) throw new Error('请选择不同的数据变量和分组变量')
    const grouped = splitGroups(rows, variable, group)
    labels = grouped.groups
    samples = grouped.data
    summary = `按“${reportLabel(group)}”分组，对“${reportLabel(variable)}”进行描述统计。`
  }
  const notes = statistic.includes('mode')
    ? ['多个观测均只出现一次时没有众数。并列时显示最小的众数。']
    : []
  const result: pub.ResultTable = {
    id: 'summary',
    title: '描述统计结果',
    headers: [type === 'peer' ? '变量' : '组别', ...statistic.map((k) => metricLabels[k])],
    rows: samples.map((sample, i) => [labels[i], ...describeSample(sample, statistic)]),
    sample:
      type === 'peer'
        ? summary
        : '按“' + group + '”分组，对“' + variable + '”进行描述统计，要求组别和数值都有效。',
    counts: samples.map((s) => s.length),
    notes,
  }
  const report = `
## 1 描述统计

${summary}

> 表 1 - 描述统计结果

${pub.tableMarkdown(result)}

${notes.join('\n')}
`
  return { report, tables: [result] }
}

export function pearsonReport(rows: DataRow[], options: PearsonOptions) {
  return pearsonAnalysis(rows, options).report
}
export function pearsonAnalysis(
  rows: DataRow[],
  { variable, alpha, correction = 'none' }: PearsonOptions,
) {
  if (variable.length < 2 || new Set(variable).size !== variable.length) {
    throw new Error('请选择至少两个互不重复的变量')
  }
  if (!(alpha > 0 && alpha < 1)) throw new Error('显著性水平须大于 0 且小于 1')
  checkPairCount(variable.length)
  const samples = numericColumns(rows, variable).map(pearsonSample)
  const names = variable.map(reportLabel)
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  const matrix: pub.Cell[][] = names.map(() => names.map(() => '-'))
  const corrected = correction !== 'none'
  for (let i = 0; i < names.length - 1; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const { r, r2, ci, t, p, df } = new PearsonCorrTest(samples[i], samples[j], alpha)
      ps.push(p)
      matrix[i][j] = matrix[j][i] = pub.value(r, corrected ? undefined : p)
      pairs.push([
        variable[i],
        variable[j],
        matrix[i][j],
        pub.value(r2, p),
        ci ? pub.bounds(ci[0], ci[1], false) : '需至少四对',
        pub.value(t, p),
        pub.probability(p),
        df,
      ])
    }
  }
  if (corrected) adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  const confidence = Number(((1 - alpha) * 100).toPrecision(12))
  const sample = {
    n: samples[0].values.length,
    sample: '所有所选变量均有效的记录。',
    correction: correlationCorrections[correction],
  }
  const tables: pub.ResultTable[] = [
    {
      id: 'pairs',
      title: 'Pearson 相关系数检验结果',
      ...sample,
      confidence,
      headers: [
        '变量A',
        '变量B',
        '相关系数(r)',
        '测定系数(r²)',
        confidence + '%置信区间',
        't',
        'p',
        '自由度',
        ...(corrected ? [sample.correction + ' p'] : []),
      ],
      rows: pairs,
      notes: corrected ? ['最后一列为校正 p，前面各项及区间均未校正。'] : [],
    },
    {
      id: 'matrix',
      title: 'Pearson 相关系数矩阵',
      ...sample,
      headers: ['', ...variable],
      rows: matrix.map((row, i) => [variable[i], ...row]),
      notes: corrected ? ['矩阵仅列出相关系数，校正 p 见逐对检验。'] : [],
    },
  ]
  const report = `
## 1 Pearson 相关系数检验

对变量${names.map((name) => `“${name}”`).join('、')}进行 Pearson 相关系数检验。所有检验均基于所选变量全部有效的 ${samples[0].values.length} 条记录。原假设为两个变量的总体相关系数等于零，显著性水平 α = ${alpha}。

> 表 1 - Pearson 相关系数检验结果${corrected ? '（最后一列为校正 p，前面各项及区间均未校正）' : ''}

${pub.tableMarkdown(tables[0])}

## 2 相关系数矩阵

> 表 2 - 相关系数矩阵

${pub.tableMarkdown(tables[1])}
`
  return { report, tables }
}

export function oneWayAnovaReport(rows: DataRow[], { value, group, method }: OneWayAnovaOptions) {
  if (value === group) throw new Error('因变量和分组变量不能相同')
  const { groups, data } = splitGroups(rows, value, group)
  if (groups.length < 2) throw new Error('分组变量至少需要两个有效水平')
  checkPairCount(groups.length)
  if (data.every((sample) => sample.length === 1)) throw new Error('组内自由度不足，请增加有效观测')
  // 模型会自行排序。用分组序号建模，确保差值方向与描述统计和 t 检验一致。
  const codes = data.flatMap((sample, i) => sample.map(() => i))
  const model = new OneWayAnova(data.flat(), codes)
  return anovaReport(
    model,
    `按“${reportLabel(group)}”分组，比较“${reportLabel(value)}”的组间差异`,
    method,
    groups,
  )
}

export function peerAnovaReport(rows: DataRow[], { value, method }: PeerAnovaOptions) {
  if (value.length < 2 || new Set(value).size !== value.length) {
    throw new Error('请选择至少两个互不重复的配对变量')
  }
  checkPairCount(value.length)
  const samples = numericColumns(rows, value)
  if (samples[0].length < 2) throw new Error('重复测量方差分析至少需要两名被试的完整记录')
  const model = new PeerAnova(samples, value)
  const names = value.map((name) => `“${reportLabel(name)}”`).join('、')
  return anovaReport(model, `比较配对变量${names}，仅使用所有变量均有效的完整记录`, method)
}

function anovaReport(
  m: OneWayAnova | PeerAnova,
  subject: string,
  method: OneWayAnovaOptions['method'],
  groups?: string[],
) {
  const groupLabel = (key: string | number) => reportLabel(groups ? groups[Number(key)] : key)
  const repeated = m instanceof PeerAnova
  const title = repeated ? '重复测量方差分析' : '单因素方差分析'
  const error = repeated ? m.MSerror : m.MSw
  if (!(error > 0) || !Number.isFinite(m.f))
    throw new Error('误差均方为零或无法计算，无法进行方差分析')
  const details = [
    ['总和 (T)', m.dfT, m.SSt, m.MSt],
    ['组间 (B)', m.dfB, m.SSb, m.MSb],
    ['组内 (W)', m.dfW, m.SSw, m.MSw],
  ]
  if (repeated)
    details.push(
      ['被试间 (Subj)', m.dfSubj, m.SSsubj, m.MSsubj],
      ['误差 (Error)', m.dfError, m.SSerror, m.MSerror],
    )

  const scheffe = method?.includes('Scheffe') ? m.scheffe() : undefined
  const bonferroni = method?.includes('Bonferroni') ? m.bonferroni() : undefined
  const tukey = method?.includes('Tukey') ? m.tukey() : undefined
  const notes = [
    `均值差异按组 A 减组 B 计算。Cohen's d 及所选事后检验使用 ${repeated ? '误差均方 MS<sub>error</sub>' : '组内均方 MS<sub>within</sub>'}。`,
  ]
  const headers = ['组A', '组B', '均值差异', "Cohen's d"]
  if (scheffe) {
    headers.push('Scheffe F', 'Scheffe p')
    notes.push('采用 Scheffe 事后检验。')
  }
  if (bonferroni) {
    headers.push('Bonferroni t', 'Bonferroni p')
    notes.push(
      `Bonferroni 列报告原始双尾 p 值，校正后的显著性水平为 ${Number(bonferroni[0].sig.toPrecision(5))}（0.05 除以 ${bonferroni.length} 次比较）。`,
    )
  }
  const kramer = tukey && m instanceof OneWayAnova && new Set(m.groupsCount).size > 1
  if (tukey) {
    if (tukey.some(({ p, HSD }) => !Number.isFinite(p) || !Number.isFinite(HSD))) {
      throw new Error('无法计算 Tukey 事后检验，请增加有效样本量或取消此项检验')
    }
    headers.push('Tukey q', 'Tukey p')
    if (kramer) {
      notes.push('Tukey–Kramer 按每对组别的实际样本量计算临界差和校正 p。')
      headers.push('临界差')
    } else notes.push(`Tukey's HSD 检验的临界差为 ${markS(tukey[0].HSD)}。`)
  }
  // 效应量及所有事后检验均按同一组别顺序遍历上三角，每对只访问一次。
  const differences = m.cohenD.map(({ groupA, groupB, diff, d }, i) => {
    const cells = [groupLabel(groupA), groupLabel(groupB), markS(diff), markS(d)]
    if (scheffe) cells.push(markS(scheffe[i].f, scheffe[i].p), markP(scheffe[i].p))
    if (bonferroni)
      cells.push(markS(bonferroni[i].t), markBonferroniP(bonferroni[i].p, bonferroni[i].sig))
    if (tukey) {
      cells.push(markS(tukey[i].q, tukey[i].p), markP(tukey[i].p))
      if (kramer) cells.push(markS(tukey[i].HSD))
    }
    return `| ${cells.join(' | ')} |`
  })

  return `
## 1 ${title}

${subject}。原假设为各水平的总体均值相等，显著性水平 α = 0.05。

> 表 1 - ${title}结果

| ${repeated ? '被试数' : '样本量'} | 水平数 | 自由度 (组间/${repeated ? '误差' : '组内'}) | F | p | η² |${repeated ? ' η²<sub>p</sub> |' : ''} Cohen's f |
| :---: | :---: | :---: | :---: | :---: | :---: |${repeated ? ' :---: |' : ''} :---: |
| ${m.n} | ${m.k} | ${m.dfB} / ${repeated ? m.dfError : m.dfW} | ${markS(m.f, m.p)} | ${markP(m.p)} | ${markS(m.r2)} |${repeated ? ` ${markS(m.r2adj)} |` : ''} ${markS(m.cohenF)} |

> 表 2 - 分析细节

| 误差项 | 自由度 (df) | 平方和 (SS) | 均方 (MS) |
| :---: | :---: | :---: | :---: |
${details.map(([label, df, ss, ms]) => `| ${label} | ${df} | ${markS(ss)} | ${markS(ms)} |`).join('\n')}

## 2 描述统计

> 表 3 - 分组描述统计

| 组别 | 计数 | 均值 | 标准差 | 总和 |
| :---: | :---: | :---: | :---: | :---: |
${m.groups.map((name, i) => `| ${groupLabel(name)} | ${m.values[i].length} | ${markS(m.groupsMean[i])} | ${markS(std(m.values[i], true, m.groupsMean[i]))} | ${markS(m.groupsSum[i])} |`).join('\n')}

## 3 组间差异

${notes.join('')}

> 表 4 - 组间差异

| ${headers.join(' | ')} |
| ${headers.map(() => ':---:').join(' | ')} |
${differences.join('\n')}
`
}
