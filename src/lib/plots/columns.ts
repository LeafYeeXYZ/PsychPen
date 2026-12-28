import type { DataRow, Variable } from '../../types'
import { sortGroupLabels } from '../calculates/groups'
import { checkColumns } from '../checkers'
import { tx } from '../locale'
import { checkDistinct, normalAxis, maxQQDots } from './options'
import { limitGroups } from './paper'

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
      throw new Error(tx('没有可用于绘图的完整记录', 'No complete cases to plot.'))
  } else {
    for (const key of numeric)
      if (!rows.some((row) => usable(row) && typeof row[key] === 'number'))
        throw new Error(
          tx('变量 {0} 没有可用于绘图的数值', '{0} has no numeric values to plot.', key),
        )
  }
}

/** 表单顺序提示、助手预检和实际绘图必须使用相同的完整样本与分组。 */
export function barGroups(
  rows: DataRow[],
  group: string | undefined,
  variables: string[],
  labels?: { gLabel?: string[]; iLabel?: string[] },
  limit = Infinity,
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
    limitGroups(groups.size, limit)
  }
  if (labels?.gLabel?.length && labels.gLabel.length !== groups.size)
    throw new Error(
      tx(
        '分组标签数量须与有效组数（{0}）一致',
        'Enter one label for each of the {0} valid groups.',
        groups.size,
      ),
    )
  if (labels?.iLabel?.length && labels.iLabel.length !== variables.length)
    throw new Error(tx('变量标签数量须与变量数量一致', 'Enter one label per variable.'))
  for (const list of [labels?.gLabel, labels?.iLabel])
    if (list && new Set(list).size !== list.length)
      throw new Error(tx('同一组有重复的自定义标签', 'Use distinct labels within each group.'))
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
  if (!counts.size) throw new Error(tx('该变量没有可绘制的有效记录', 'No valid values to plot.'))
  if (labels?.length && labels.length !== counts.size)
    throw new Error(
      tx(
        '自定义标签应与有效类别数量（{0}）相同',
        'Enter one label for each of the {0} valid categories.',
        counts.size,
      ),
    )
  if (labels && new Set(labels).size !== labels.length)
    throw new Error(tx('饼图类别标签有重复', 'Use distinct labels for pie slices.'))
  return sortGroupLabels(counts.keys(), numeric).map((name, i) => ({
    name: labels?.[i] ?? name,
    value: counts.get(name) ?? 0,
  }))
}

/** Custom ordering is only practical for a small set of levels. */
export function groupChoices(rows: DataRow[], column?: string) {
  if (!column) return []
  const keys = new Set<string>()
  for (const row of rows) {
    if (row[column] !== undefined) keys.add(String(row[column]))
    if (keys.size > 150) return []
  }
  return Array.from(keys, (value) => ({ value, label: value }))
}
