import { defaultOmega, possibleFactors } from 'psychpen/factors'
import { AlphaReliability, CorrReliability, HalfReliability } from 'psychpen/reliability'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import * as pub from '../publication/table'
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

/**
 * Use the same complete cases for all items, both halves and omega.
 * 各题、两半和 ω 系数均使用同一组完整记录。
 */
function samples(rows: DataRow[], variables: string[], group?: string) {
  if (variables.length < 2) throw new Error(tx('至少选择两个变量', 'Select at least two variables'))
  if (new Set(variables).size !== variables.length)
    throw new Error(
      tx('信度分析的变量有重复', 'Select distinct variables for reliability analysis.'),
    )
  if (group && variables.includes(group))
    throw new Error(
      tx('请将分组变量从待检验变量中移除', 'Remove the grouping variable from the test variables.'),
    )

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
  if (!groups.size)
    throw new Error(tx('没有完整的信度分析记录', 'No complete cases for reliability analysis.'))
  return sortGroupLabels(groups.keys(), numeric).map((label) => {
    const items = groups.get(label)
    if (!items || items[0].length < 2)
      throw new Error(
        group
          ? tx('每个分组至少需要两条完整记录', 'Each group needs at least two complete cases.')
          : tx('至少需要两条完整记录', 'At least two complete cases are required.'),
      )
    return { label, items, n: items[0].length }
  })
}

function names(variables: string[]) {
  return variables.map((name) => `“${reportLabel(name)}”`).join(tx('、', ', '))
}

function grouping(group?: string) {
  return group ? tx('按“{0}”分组计算。', ' Grouped by “{0}”.', reportLabel(group)) : ''
}

export function corrReliabilityReport(
  rows: DataRow[],
  { variables, group }: CorrReliabilityOptions,
) {
  if (variables.length !== 2)
    throw new Error(
      tx(
        '重测或复本信度需要两个变量',
        'Test–retest or alternate-form reliability requires two variables.',
      ),
    )
  const values = samples(rows, variables, group).map(({ label, items: [a, b], n }) => {
    const model = new CorrReliability(a, b)
    return [label, n, pub.value(model.r[0]), pub.value(model.r2[0])]
  })
  const title = tx('重测信度与复本信度', 'Test–retest and alternate-form reliability')
  const { tables, table } = pub.createTables()
  const result = table(
    title,
    [
      tx('分组', 'Group'),
      tx('样本量', 'Sample size'),
      tx('相关系数(rₓₓ)', 'Correlation (rₓₓ)'),
      tx('测定系数(rₓₓ²)', 'Coefficient of determination (rₓₓ²)'),
    ],
    values,
  )
  const report = `
## ${title}

${tx('{0} 的 Pearson 相关。{1}', 'Pearson correlation for {0}.{1}', names(variables), grouping(group))}

${result}
`
  return { report, tables }
}

export function halfReliabilityReport(
  rows: DataRow[],
  { variablesA, variablesB, group }: HalfReliabilityOptions,
) {
  const k = variablesA.length
  if (!k || !variablesB.length)
    throw new Error(tx('前后两半都需要选择变量', 'Select items for both halves.'))
  if (k !== variablesB.length)
    throw new Error(
      tx('分半信度要求前后两半题数相等', 'Both halves must contain the same number of items.'),
    )
  const values = samples(rows, [...variablesA, ...variablesB], group).map(({ label, items, n }) => {
    const model = new HalfReliability(items.slice(0, k), items.slice(k))
    return [label, n, k, variablesB.length, pub.value(model.r[0])]
  })
  const title = tx('分半信度', 'Split-half reliability')
  const { tables, table } = pub.createTables()
  const result = table(
    title,
    [
      tx('分组', 'Group'),
      tx('样本量', 'Sample size'),
      tx('前半部分题目数', 'First-half items'),
      tx('后半部分题目数', 'Second-half items'),
      tx('修正后相关系数(rₓₓ)', 'Corrected rₓₓ'),
    ],
    values,
  )
  const report = `
## ${title}

${tx('前半题目为{0}，后半题目为{1}。采用 Spearman–Brown 修正。{2}', 'First half: {0}. Second half: {1}. Spearman–Brown correction applied.{2}', names(variablesA), names(variablesB), grouping(group))}

${result}
`
  return { report, tables }
}

const reference = `
##### References

> Hayes, A. F., & Coutts, J. J. (2020). Use Omega Rather than Cronbach’s Alpha for Estimating Reliability. But…. Communication Methods and Measures, 14(1), 1–24. https://doi.org/10.1080/19312458.2020.1718629
`

export async function homoReliabilityReport(
  rows: DataRow[],
  { variables, group, calculateOmega, manualNFactors }: HomoReliabilityOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const groups = samples(rows, variables, group)
  const alpha = groups.map(({ items }) => new AlphaReliability(items).alpha[0])
  const omega: number[] = []
  const notes: string[] = []
  const factors = manualNFactors ?? defaultOmega(variables.length)
  if (
    calculateOmega &&
    (!Number.isSafeInteger(factors) || factors < 1 || factors >= variables.length)
  )
    throw new Error(
      tx(
        'Omega 因子数须为小于题目数的正整数',
        'For omega, enter a positive integer below the item count.',
      ),
    )
  const estimateOmega = calculateOmega && possibleFactors(variables.length).includes(factors)
  if (estimateOmega) {
    const result = await runOmega(
      groups.map(({ items }) => items.map((item) => Float64Array.from(item))),
      factors,
      signal,
    )
    result.forEach(({ value, keys }, i) => {
      if (!Number.isFinite(value))
        throw new Error(
          tx(
            'Omega 计算失败，请检查题目变异、样本量和因子数',
            'Check item variance, sample size and number of factors for omega',
          ),
        )
      omega.push(value)
      const reversed = variables.filter((_, j) => keys[j] < 0)
      if (reversed.length)
        notes.push(
          tx(
            '{0}计算 ω 时自动反向{1}，α 仍使用原计分。',
            '{0}Items reverse-scored for ω: {1}. α uses the original scores.',
            group ? tx('{0} 组', 'Group {0}: ', reportLabel(groups[i].label)) : '',
            names(reversed),
          ),
        )
    })
  } else if (calculateOmega)
    notes.push(
      variables.length < 3
        ? tx('总 ω 至少需要 3 道题。', 'Total ω requires at least three items.')
        : tx(
            '模型自由度为负，无法估计总 ω。请减少因子数或增加题目。',
            'Total ω is unavailable because the model has negative degrees of freedom. Reduce the number of factors or add items.',
          ),
    )
  const values = groups.map(({ label, n }, i) => [
    label,
    variables.length,
    n,
    pub.value(alpha[i]),
    ...(estimateOmega ? [pub.value(omega[i])] : []),
  ])
  const title = tx('同质性信度', 'Internal consistency')
  const { tables, table } = pub.createTables()
  const result = table(
    title,
    [
      tx('分组', 'Group'),
      tx('量表题目数', 'Items'),
      tx('样本量', 'Sample size'),
      'Cronbach’s α',
      ...(estimateOmega ? ['ω'] : []),
    ],
    values,
  )
  const report = `
## ${title}

${tx('量表题目为{0}。{1}{2}', 'Items: {0}.{1}{2}', names(variables), grouping(group), estimateOmega ? tx('用最小残差法提取 {0} 个因子，计算标准化总 Omega 系数。', ' Standardized total omega uses minimum residual extraction. Factors: {0}.', factors) : '')}

${result}
${notes.map((note) => '\n> ' + note + '\n').join('')}${estimateOmega ? reference : ''}`
  return { report, tables }
}
