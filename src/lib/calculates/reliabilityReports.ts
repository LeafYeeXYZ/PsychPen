import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { defaultOmega } from '../statistics/factors/options'
import { AlphaRealiability, CorrRealiability, HalfRealiability } from '../statistics/reliability'
import { markS } from '../utils'
import { sortGroupLabels } from './groups'
import { reportLabel } from './reportLabel'
import { runOmega } from './runFactors'

export interface CorrReliabilityOptions {
  variables: [string, string]
  group?: string
}
export interface HalfReliabilityOptions {
  variablesA: string[]
  variablesB: string[]
  group?: string
}
export interface HomoReliabilityOptions {
  variables: string[]
  group?: string
  calculateOmega?: boolean
  manualNFactors?: number
}

/** 每项分析按被试整行排除缺失记录，保证各题、两半与 Omega 使用同一批样本。 */
function samples(rows: DataRow[], variables: string[], group?: string) {
  if (variables.length < 2) throw new Error('至少选择两个变量')
  if (new Set(variables).size !== variables.length) throw new Error('信度分析的变量不能重复')
  if (group && variables.includes(group)) throw new Error('分组变量不能同时用作待检验变量')

  const groups = new Map<string, number[][]>()
  let numeric = true
  for (const row of rows) {
    const label = group ? row[group] : '-'
    if (label === undefined || !variables.every((name) => typeof row[name] === 'number')) continue
    if (typeof label !== 'number') numeric = false
    const key = String(label)
    let items = groups.get(key)
    if (!items) {
      items = variables.map(() => [])
      groups.set(key, items)
    }
    for (const [i, name] of variables.entries()) items[i].push(numericValue(row[name]))
  }
  if (!groups.size) throw new Error('没有完整的信度分析记录')
  return sortGroupLabels(groups.keys(), numeric).map((label) => {
    const items = groups.get(label)
    if (!items || items[0].length < 2)
      throw new Error((group ? '每个分组' : '') + '至少需要两条完整记录')
    return { label: reportLabel(label), items, n: items[0].length }
  })
}

function names(variables: string[]) {
  return variables.map((name) => `“${reportLabel(name)}”`).join('、')
}

function grouping(group?: string) {
  return group ? `按“${reportLabel(group)}”分组计算。` : ''
}

export function corrReliabilityReport(
  rows: DataRow[],
  { variables, group }: CorrReliabilityOptions,
) {
  if (variables.length !== 2) throw new Error('重测或复本信度需要两个变量')
  const table = samples(rows, variables, group).map(({ label, items: [a, b], n }) => {
    const model = new CorrRealiability(a, b)
    return `| ${label} | ${n} | ${markS(model.r[0])} | ${markS(model.r2[0])} |`
  })
  return `
## 1 重测信度/复本信度分析

计算${names(variables)}的 Pearson 相关系数。${grouping(group)}

> 表 1 - 重测信度/复本信度分析结果

| 分组 | 样本量 | 相关系数(r<sub>xx</sub>) | 测定系数(r<sub>xx</sub><sup>2</sup>) |
| :---: | :---: | :---: | :---: |
${table.join('\n')}
`
}

export function halfReliabilityReport(
  rows: DataRow[],
  { variablesA, variablesB, group }: HalfReliabilityOptions,
) {
  const k = variablesA.length
  if (!k || !variablesB.length) throw new Error('前后两半都需要选择变量')
  if (k !== variablesB.length) throw new Error('分半信度要求前后两半题数相等')
  const table = samples(rows, [...variablesA, ...variablesB], group).map(({ label, items, n }) => {
    const model = new HalfRealiability(items.slice(0, k), items.slice(k))
    return `| ${label} | ${n} | ${k} | ${variablesB.length} | ${markS(model.r[0])} |`
  })
  return `
## 1 分半信度分析

前半部分题目包括${names(variablesA)}，后半部分题目包括${names(variablesB)}。对两半得分的相关系数进行 Spearman-Brown 修正。${grouping(group)}

> 表 1 - 分半信度分析结果

| 分组 | 样本量 | 前半部分题目数 | 后半部分题目数 | 修正后相关系数(r<sub>xx</sub>) |
| :---: | :---: | :---: | :---: | :---: |
${table.join('\n')}
`
}

const reference = `
##### 参考文献

> Hayes, A. F., & Coutts, J. J. (2020). Use Omega Rather than Cronbach’s Alpha for Estimating Reliability. But…. Communication Methods and Measures, 14(1), 1–24. https://doi.org/10.1080/19312458.2020.1718629
`

export async function homoReliabilityReport(
  rows: DataRow[],
  { variables, group, calculateOmega, manualNFactors }: HomoReliabilityOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const groups = samples(rows, variables, group)
  const alpha = groups.map(({ items }) => new AlphaRealiability(items).alpha[0])
  const omega: number[] = []
  const notes: string[] = []
  if (calculateOmega) {
    if (
      manualNFactors != null &&
      (!Number.isSafeInteger(manualNFactors) ||
        manualNFactors < 1 ||
        manualNFactors >= variables.length)
    )
      throw new Error('Omega 因子数须为小于题目数的正整数')
    const result = await runOmega(
      groups.map(({ items }) => items.map((item) => Float64Array.from(item))),
      manualNFactors,
      signal,
    )
    result.forEach(({ value, keys, underidentified }, i) => {
      if (!Number.isFinite(value)) throw new Error('Omega 计算失败，请检查题目变异、样本量和因子数')
      omega.push(value)
      const reversed = variables.filter((_, j) => keys[j] < 0)
      if (reversed.length)
        notes.push(
          (group ? groups[i].label + ' 组' : '') +
            '计算 ω 时按一般因子方向自动反向' +
            names(reversed) +
            '，α 仍使用原计分。',
        )
      if (i === 0 && underidentified)
        notes.push('模型自由度为负，ω 仅供探索。请结合量表结构减少因子数或增加题目。')
    })
  }
  const table = groups.map(
    ({ label, n }, i) =>
      `| ${label} | ${variables.length} | ${n} | ${markS(alpha[i])} |${calculateOmega ? ` ${markS(omega[i])} |` : ''}`,
  )
  return `
## 1 同质性信度分析

对量表题目${names(variables)}计算 Cronbach’s α 系数。${grouping(group)}${calculateOmega ? `用最小残差法提取 ${manualNFactors ?? defaultOmega(variables.length)} 个因子，计算标准化总 Omega 系数。` : ''}

> 表 1 - 同质性信度分析结果

| 分组 | 量表题目数 | 样本量 | alpha 系数 |${calculateOmega ? ' omega 系数 |' : ''}
| :---: | :---: | :---: | :---: |${calculateOmega ? ' :---: |' : ''}
${table.join('\n')}
${notes.map((note) => '\n> ' + note + '\n').join('')}${calculateOmega ? reference : ''}`
}
