import type { RandomPlan } from 'psychpen/sheet'

import type { DataRow, Variable } from '../../types'
import { sourceRows } from '../calculates/sourceRows'
import { tx } from '../locale'
import { missingRule } from './fields'

export interface RandomSettings {
  name: string
  stratum?: string
  id?: string
  seed: number
  plan: RandomPlan
}

export interface RandomStep extends RandomSettings {
  kind: 'random'
  filter: string
  filterSeed: number
}

function sourceColumn(cols: Variable[], name?: string) {
  if (!name) return
  const column = cols.find((c) => !c.derived && c.name === name)
  if (!column)
    throw new Error(
      tx(
        '请选择已有源变量，无法使用「{0}」',
        'Choose an existing source column in place of “{0}”.',
        name,
      ),
    )
  return column
}

function recorded(row: DataRow, column: Variable) {
  const value = Object.hasOwn(row, column.name) ? row[column.name] : undefined
  return missingRule(value, column) || !String(value).trim() ? undefined : value
}

export function randomFrame(
  data: DataRow[],
  view: { dataCols: Variable[]; unfiltered?: DataRow[]; dataRows: DataRow[] },
  step: RandomStep,
) {
  const { dataCols, unfiltered, dataRows } = view
  const { name } = step
  if (!name.trim() || name.trim() !== name || name === '__proto__')
    throw new Error(
      tx(
        '请输入有效的新列名，首尾不要留空格',
        'Enter a valid column name without surrounding spaces.',
      ),
    )
  if (dataCols.some((c) => c.name === name))
    throw new Error(tx('变量名 {0} 已存在', 'Variable {0} already exists', name))
  const stratum = sourceColumn(dataCols, step.stratum)
  const id = sourceColumn(dataCols, step.id)
  if (id && stratum === id)
    throw new Error(
      tx('分层变量和 ID 须使用不同的列', 'Use different columns for the stratum and ID.'),
    )
  if (!dataRows.length)
    throw new Error(tx('筛选后没有可用记录', 'No observations remain after filtering.'))
  // Filtered rows refer to processed values. Look up the corresponding recorded values by position.
  const positions = dataRows.length === data.length ? undefined : sourceRows(dataRows, unfiltered)
  if (!positions && dataRows.length !== data.length)
    throw new Error(
      tx('无法对应原行号，请重新应用筛选', 'Reapply the filter to recover original row numbers.'),
    )
  const strata = Array<string | number | undefined>(data.length).fill(undefined)
  const seen = new Map<string, number>()
  let eligible = 0
  for (let i = 0; i < dataRows.length; i++) {
    const index = positions ? positions[i] - 1 : i
    const row = data[index]
    const level = stratum ? recorded(row, stratum) : 1
    if (level === undefined) continue
    if (id) {
      const value = recorded(row, id)
      if (value === undefined)
        throw new Error(
          tx('筛选前第 {0} 行的 ID 缺失，请核对记录', 'Missing ID in original row {0}.', index + 1),
        )
      const key = String(value).trim()
      const first = seen.get(key)
      if (first !== undefined)
        throw new Error(
          tx(
            '筛选前第 {0}、{1} 行的 ID 重复，请使用逐行唯一的标识',
            'Duplicate ID in original rows {0} and {1}. Choose a unique row ID.',
            first,
            index + 1,
          ),
        )
      seen.set(key, index + 1)
    }
    strata[index] = level
    eligible++
  }
  if (!eligible)
    throw new Error(
      tx('分层变量全部缺失，请更换变量', 'No observed strata. Choose a different column.'),
    )
  return {
    strata,
    eligible,
    filtered: data.length - dataRows.length,
    missing: dataRows.length - eligible,
  }
}

export function addRandomColumn(
  data: DataRow[],
  columns: Variable[],
  name: string,
  values: (number | undefined)[],
) {
  if (values.length !== data.length || columns.some((c) => c.name === name))
    throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
  return {
    data: data.map((row, index) => ({ [name]: values[index], ...row })),
    columns: [{ name }, ...columns],
  }
}
