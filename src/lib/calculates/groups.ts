import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { yieldToPaint } from '../utils'

export function numericColumns(rows: DataRow[], names: string[]) {
  const usable = rows.filter((row) => names.every((key) => typeof row[key] === 'number'))
  if (!usable.length) throw new Error('没有完整的数值记录')
  return names.map((name) => usable.map((row) => numericValue(row[name])))
}

const collator = new Intl.Collator('zh-CN', { numeric: true })

/** 批量比较时让出主线程，短任务不创建帧回调和定时器。 */
export function calculationBreaks(signal: AbortSignal) {
  let start = performance.now()
  return async () => {
    if (performance.now() - start > 16) {
      await yieldToPaint(signal)
      start = performance.now()
    }
    signal.throwIfAborted()
  }
}

// 高基数分组可能导致两两比较表耗尽页面内存。
export function checkPairCount(size: number) {
  const pairs = (size * (size - 1)) / 2
  if (pairs > 10_000)
    throw new Error(`两两比较共 ${pairs} 对，超过 10000 对上限，请减少变量或分组水平`)
}

export function uniqueVariables(names: string[]) {
  if (names.some((name) => !name) || new Set(names).size !== names.length)
    throw new Error('请完整选择变量，各变量不能重复')
}

/** 在同一批记录中确定类别顺序，分组标签留在前端，模型只使用从 0 起的整数。 */
export function encodeGroups(rows: DataRow[], name: string, max?: number) {
  const values = rows.map((row) => row[name])
  if (values.some((v) => v === undefined)) throw new Error('分组变量含有缺失值')
  const labels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  if (labels.length < 2) throw new Error(`${name} 至少需要两个有效水平`)
  if (max && labels.length > max)
    throw new Error(`${name} 最多支持 ${max} 个水平，请确认选择了分类变量`)
  const codes = new Map(labels.map((label, i) => [label, i]))
  return { labels, codes: values.map((v) => codes.get(String(v)) ?? -1) }
}

export function completeRows(rows: DataRow[], numeric: string[], groups: string[] = []) {
  uniqueVariables([...numeric, ...groups])
  const valid = rows.filter(
    (row) =>
      numeric.every((key) => Number.isFinite(row[key])) &&
      groups.every((key) => row[key] !== undefined),
  )
  if (!valid.length) throw new Error('没有完整的有效记录')
  return valid
}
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
    if (typeof value !== 'number' || !Number.isFinite(value) || label === undefined) continue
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
