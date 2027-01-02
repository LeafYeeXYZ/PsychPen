import type { CorrelationTableOptions } from 'psychpen/correlation'

import { tx } from '../locale'
import { checkPairCount, uniqueVariables } from './groups'

export interface CorrelationTableValues extends Omit<CorrelationTableOptions, 'reliability'> {
  variables: string[]
  stars?: boolean
  reliability?: { variable: string; items?: string[]; coefficient?: number }[]
}

export function tableColumns({ variables, diagonal, reliability = [] }: CorrelationTableValues) {
  if (variables.length < 2)
    throw new Error(tx('请至少选择两个变量', 'Select at least two variables.'))
  uniqueVariables(variables)
  checkPairCount(variables.length)
  if (diagonal === 'reliability' && !reliability.length)
    throw new Error(tx('请至少为一个变量添加信度', 'Add reliability for at least one variable.'))
  if (diagonal !== 'reliability' && reliability.length)
    throw new Error(tx('请将对角线设为信度系数', 'Select reliability for the diagonal.'))
  const names = new Set(variables)
  const assigned = new Set<string>()
  for (const { variable, items = [], coefficient } of reliability) {
    if (!variables.includes(variable) || assigned.has(variable))
      throw new Error(
        tx('每个表中变量只能指定一次信度', 'Assign reliability once per selected variable.'),
      )
    assigned.add(variable)
    if (coefficient === undefined ? items.length < 2 : items.length > 0)
      throw new Error(
        tx(
          '请为 {0} 选择至少两道同向题目或填写一个信度系数，两者选一',
          'For {0}, choose at least two keyed items or enter a coefficient, but not both.',
          variable,
        ),
      )
    uniqueVariables([variable, ...items])
    for (const name of items) names.add(name)
  }
  return [...names]
}
