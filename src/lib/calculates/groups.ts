import { sortGroupLabels, uniqueVariables } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import { yieldToPaint } from '../utils'

export function numericColumns(rows: DataRow[], names: string[]) {
  const usable = rows.filter((row) => names.every((key) => typeof row[key] === 'number'))
  if (!usable.length) throw new Error(tx('没有完整的数值记录', 'No complete numeric observations'))
  return names.map((name) => usable.map((row) => numericValue(row[name])))
}

export { encodeGroups, sortGroupLabels, uniqueVariables } from 'psychpen/descriptive'

/**
 * Return a cancellation check that yields for painting after 16 ms of work.
 * 返回取消检查函数，连续计算超过 16 毫秒时让出主线程供页面绘制。
 */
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

// Pairwise results grow quadratically and can exhaust browser memory.
export function checkPairCount(size: number) {
  const pairs = (size * (size - 1)) / 2
  if (pairs > 10_000)
    throw new Error(
      tx(
        '两两比较共 {0} 对，超过 10000 对上限，请减少变量或分组水平',
        '{0} pairs exceed the 10,000-pair limit. Reduce the number of variables or levels',
        pairs,
      ),
    )
}

function complete(row: DataRow, numeric: string[], groups: string[]) {
  return (
    numeric.every((key) => Number.isFinite(row[key])) &&
    groups.every((key) => row[key] !== undefined)
  )
}

export function completeRows(rows: DataRow[], numeric: string[], groups: string[] = []) {
  uniqueVariables([...numeric, ...groups])
  const valid = rows.filter((row) => complete(row, numeric, groups))
  if (!valid.length) throw new Error(tx('没有完整的有效记录', 'No complete observations'))
  return valid
}

// Use the model's complete cases for the event and reference selectors.
export function predictionLevels(
  rows: DataRow[],
  column: string,
  numeric: string[],
  otherGroup: string | undefined,
  max: number,
) {
  const groups = otherGroup ? [column, otherGroup] : [column]
  const levels = new Set<string>()
  let numbers = true
  for (const row of rows) {
    if (!complete(row, numeric, groups)) continue
    const value = row[column]
    if (typeof value !== 'number') numbers = false
    levels.add(String(value))
    if (levels.size > max) return []
  }
  return levels.size < 2 ? [] : sortGroupLabels(levels, numbers)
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
  if (!groups.size) throw new Error(tx('没有有效的分组记录', 'No valid grouped observations'))
  const labels = sortGroupLabels(groups.keys(), numeric)
  return { groups: labels, data: labels.map((key) => groups.get(key) ?? []) }
}
/**
 * Require exactly two groups with at least two valid observations each.
 * 要求恰有两个有效组，且每组至少有两条有效观测。
 */
export function twoGroups(rows: DataRow[], dataVar: string, groupVar: string) {
  if (dataVar === groupVar)
    throw new Error(
      tx('请使用不同的数据变量和分组变量', 'Select different data and grouping variables'),
    )
  const { groups, data } = splitGroups(rows, dataVar, groupVar)
  if (groups.length !== 2)
    throw new Error(tx('分组变量需有两个有效水平', 'The grouping variable needs two valid levels'))
  if (data.some((values) => values.length < 2))
    throw new Error(
      tx(
        '每组至少需要两条有效的数值记录',
        'Each group needs at least two valid numeric observations',
      ),
    )
  return {
    group1label: groups[0],
    group2label: groups[1],
    group1data: data[0],
    group2data: data[1],
  }
}
