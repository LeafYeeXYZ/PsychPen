import { effectSize } from 'psychpen/effects'
import { defaultOmega, possibleFactors } from 'psychpen/factors'
import { AlphaReliability, CorrReliability, HalfReliability } from 'psychpen/reliability'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sampleSize } from './analysisResult'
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
    return { label: group ? label : tx('全部', 'Overall'), items, n: items[0].length }
  })
}

function names(variables: string[]) {
  return variables.map((name) => `“${reportLabel(name)}”`).join(tx('、', ', '))
}

function sample(groups: { n: number }[], total: number, group?: string) {
  return (
    sampleSize(
      groups.reduce((sum, g) => sum + g.n, 0),
      total,
    ) + (group ? tx('按“{0}”分组。', 'Grouped by “{0}”. ', reportLabel(group)) : '')
  )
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
  const groups = samples(rows, variables, group)
  let missingInterval = false
  const values = groups.map(({ label, items: [a, b], n }) => {
    const model = new CorrReliability(a, b)
    const r = model.r[0]
    const ci = n >= 4 ? effectSize({ kind: 'correlation', r, n })[0].ci : undefined
    if (!ci) missingInterval = true
    return [label, n, pub.bounded(r), pub.bounded(model.r2[0]), ci ? pub.boundedCI(...ci) : '—']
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
      'rₓₓ 95% CI',
    ],
    values,
  )
  const report = `
## ${title}

${sample(groups, rows.length, group)}${tx('{0} 的 Pearson 相关。', 'Pearson correlation for {0}.', names(variables))}

${result}

${tx('各相关系数的区间用 Fisher 变换单独估计。', 'Pointwise intervals use Fisher’s transformation.')}${missingInterval ? tx('不足 4 对或完全相关时无法估计区间。', ' Intervals require at least four pairs and a nonperfect correlation.') : ''}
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
  const groups = samples(rows, [...variablesA, ...variablesB], group)
  const values = groups.map(({ label, items, n }) => {
    const model = new HalfReliability(items.slice(0, k), items.slice(k))
    return [label, n, k, variablesB.length, pub.bounded(model.r[0])]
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

${sample(groups, rows.length, group)}${tx('前半题目为{0}，后半题目为{1}。按两半总分的相关，经 Spearman–Brown 修正估计整份量表的信度。', 'First half: {0}. Second half: {1}. Full-scale reliability uses the Spearman–Brown correction of the correlation between half totals.', names(variablesA), names(variablesB))}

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
  if (alpha.some((a) => a < 0))
    notes.push(
      tx(
        'α 为负，请核对题目计分方向和题间相关。',
        'For negative α, check item scoring directions and inter-item correlations.',
      ),
    )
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
    pub.bounded(alpha[i]),
    ...(estimateOmega ? [pub.bounded(omega[i])] : []),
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

${sample(groups, rows.length, group)}${tx('α 按{0}的原始得分计算。{1}', 'Raw α uses the scores for {0}.{1}', names(variables), estimateOmega ? tx('用最小残差法提取 {0} 个因子，计算标准化总 Omega 系数。', ' Standardized total omega uses minimum residual extraction. Factors: {0}.', factors) : '')}

${result}
${notes.map((note) => '\n> ' + note + '\n').join('')}${estimateOmega ? reference : ''}`
  return { report, tables }
}
