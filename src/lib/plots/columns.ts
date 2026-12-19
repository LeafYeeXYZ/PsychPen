import type { DataRow, Variable } from '../../types'
import { sortGroupLabels } from '../calculates/groups'
import { checkColumns } from '../checkers'
import { checkDistinct, normalAxis, maxQQDots } from './options'

export function validateColumns(
  numeric: string[],
  groups: string[],
  cols: Variable[],
  rows: DataRow[],
  paired = true,
) {
  checkDistinct([...numeric, ...groups])
  checkColumns(cols, numeric, groups)
  const usable = (row: DataRow) => groups.every((key) => row[key] !== undefined)
  if (paired) {
    if (!rows.some((row) => usable(row) && numeric.every((key) => typeof row[key] === 'number')))
      throw new Error('没有可用于绘图的完整记录')
  } else {
    for (const key of numeric)
      if (!rows.some((row) => usable(row) && typeof row[key] === 'number'))
        throw new Error(`变量 ${key} 没有可用于绘图的数值`)
  }
}

/** 表单顺序提示、助手预检和实际绘图必须使用相同的完整样本与分组。 */
export function barGroups(
  rows: DataRow[],
  group: string | undefined,
  variables: string[],
  labels?: { gLabel?: string[]; iLabel?: string[] },
) {
  const groups = new Map<string, DataRow[]>()
  let numeric = true
  for (const row of rows) {
    if (group && row[group] === undefined) continue
    if (!variables.every((key) => typeof row[key] === 'number')) continue
    if (group && typeof row[group] !== 'number') numeric = false
    const key = group ? String(row[group]) : ''
    const records = groups.get(key) ?? []
    records.push(row)
    groups.set(key, records)
  }
  if (labels?.gLabel?.length && labels.gLabel.length !== groups.size)
    throw new Error(`分组标签数量须与有效组数（${groups.size}）一致`)
  if (labels?.iLabel?.length && labels.iLabel.length !== variables.length)
    throw new Error('变量标签数量须与变量数量一致')
  for (const list of [labels?.gLabel, labels?.iLabel])
    if (list && new Set(list).size !== list.length) throw new Error('同一组自定义标签不能重复')
  return { groups, keys: sortGroupLabels(groups.keys(), numeric) }
}

/** 两列按行配对，与绘图时过滤缺失值的方式保持一致。 */
export function qqDotCount(rows: DataRow[], xVar?: string, yVar?: string) {
  const names = [xVar, yVar].filter((v): v is string => v !== undefined && v !== normalAxis)
  let count = 0
  for (const row of rows) {
    if (names.every((name) => typeof row[name] === 'number')) count++
    if (count === maxQQDots) break
  }
  return Math.max(4, count)
}

export function pieSlices(rows: DataRow[], variable: string, labels?: string[]) {
  const counts = new Map<string, number>()
  let numeric = true
  for (const row of rows) {
    const value = row[variable]
    if (value === undefined) continue
    if (typeof value !== 'number') numeric = false
    const key = String(value)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  if (!counts.size) throw new Error('该变量没有可绘制的有效记录')
  if (labels?.length && labels.length !== counts.size)
    throw new Error(`自定义标签应与有效类别数量（${counts.size}）相同`)
  if (labels && new Set(labels).size !== labels.length)
    throw new Error('饼图类别的自定义标签不能重复')
  return sortGroupLabels(counts.keys(), numeric).map((name, i) => ({
    name: labels?.[i] ?? name,
    value: counts.get(name) ?? 0,
  }))
}
