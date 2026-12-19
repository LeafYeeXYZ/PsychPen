import type { DataRow } from '../../types'
import { numericValue } from '../checkers'

export function numericColumns(rows: DataRow[], names: string[]) {
  const usable = rows.filter((row) => names.every((key) => typeof row[key] === 'number'))
  if (!usable.length) throw new Error('没有完整的数值记录')
  return names.map((name) => usable.map((row) => numericValue(row[name])))
}

const collator = new Intl.Collator('zh-CN', { numeric: true })
export function sortGroupLabels(labels: Iterable<string>, numeric: boolean) {
  return Array.from(labels).toSorted((a, b) =>
    numeric ? Number(a) - Number(b) : collator.compare(a, b),
  )
}

export function splitGroups(rows: DataRow[], variable: string, group: string) {
  const groups = new Map<string, number[]>()
  let numeric = true
  for (const row of rows) {
    const value = row[variable],
      label = row[group]
    if (typeof value !== 'number' || label === undefined) continue
    if (typeof label !== 'number') numeric = false
    const key = String(label)
    const values = groups.get(key) ?? []
    values.push(value)
    groups.set(key, values)
  }
  if (!groups.size) throw new Error('没有有效的分组记录')
  const labels = sortGroupLabels(groups.keys(), numeric)
  return { groups: labels, data: labels.map((key) => groups.get(key) ?? []) }
}
/** 手动分析与 AI 调用共用相同的有效样本和组别顺序。 */
export function twoGroups(rows: DataRow[], dataVar: string, groupVar: string) {
  if (dataVar === groupVar) throw new Error('请使用不同的数据变量和分组变量')
  const { groups, data } = splitGroups(rows, dataVar, groupVar)
  if (groups.length !== 2) throw new Error('分组变量需有两个有效水平')
  if (data.some((values) => values.length < 2)) throw new Error('每组至少需要两条有效的数值记录')
  return {
    group1label: groups[0],
    group2label: groups[1],
    group1data: data[0],
    group2data: data[1],
  }
}
