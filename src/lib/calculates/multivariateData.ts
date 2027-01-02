import type { DataRow } from '../../types'
import { tx } from '../locale'
import { uniqueVariables } from './groups'

export interface MultivariateSample {
  length: number
  indices: number[]
  data: number[][]
  groups: (number | string)[]
}

export function complete(
  rows: DataRow[] | MultivariateSample,
  variables: string[],
  group?: string,
  maxRows?: number,
): MultivariateSample {
  if (!Array.isArray(rows)) return rows
  uniqueVariables(group === undefined ? variables : [...variables, group])
  const indices: number[] = []
  const groups: (number | string)[] = []
  rows.forEach((row, i) => {
    if (!variables.every((key) => Number.isFinite(row[key]))) return
    if (group !== undefined) {
      const value = Object.hasOwn(row, group) ? row[group] : undefined
      if (value === undefined || value === '') return
      groups.push(value)
    }
    indices.push(i)
    if (maxRows && indices.length > maxRows)
      throw new RangeError(
        tx(
          '层次聚类最多支持 {0} 个完整个案，请先筛选数据',
          'Hierarchical clustering supports up to {0} complete cases. Filter the data first.',
          maxRows,
        ),
      )
  })
  if (!indices.length) throw new Error(tx('没有完整的有效记录', 'No complete observations'))
  return {
    length: rows.length,
    indices,
    groups,
    data: variables.map((key) => indices.map((i) => Number(rows[i][key]))),
  }
}

export function derivedColumn(
  name: string,
  values: (number | string)[],
  indices: number[],
  total: number,
) {
  const column = Array<number | string | undefined>(total).fill(undefined)
  indices.forEach((index, i) => {
    column[index] = values[i]
  })
  return { name, values: column }
}

export function sampleNote(n: number, total: number) {
  return n === total
    ? tx('全部记录均完整。', 'All cases were complete.')
    : tx('因缺失排除 {0} 条记录。', 'Cases excluded for missing data: {0}.', total - n)
}
