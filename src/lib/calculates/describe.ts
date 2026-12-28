import { mean, quantile, std } from 'psychpen/descriptive'

import type { DataRow, Variable } from '../../types.ts'

function counts(rows: DataRow[], name: string) {
  let valid = 0
  const levels = new Set<string | number>()
  for (const row of rows) {
    const value = row[name]
    if (value === undefined || !Object.hasOwn(row, name)) continue
    valid++
    levels.add(value)
  }
  return { valid, missing: rows.length - valid, unique: levels.size }
}

// 筛选不会改动变量表的完整摘要。下拉选项和助手按同一份筛选快照按需统计。
const filtered = new WeakMap<DataRow[], Map<string, ReturnType<typeof counts>>>()
export function filteredCounts(rows: DataRow[], name: string) {
  let columns = filtered.get(rows)
  if (!columns) {
    columns = new Map()
    filtered.set(rows, columns)
  }
  const saved = columns.get(name)
  if (saved) return saved
  const result = counts(rows, name)
  columns.set(name, result)
  return result
}

// 已排序样本只扫描一次。并列时保留最小众数，多个观测各仅出现一次则没有众数。
function frequencies(values: Float64Array) {
  let unique = 0,
    longest = 0,
    run = 0
  let mode: number | undefined
  for (let i = 0; i < values.length; i++) {
    if (i === 0 || values[i] !== values[i - 1]) {
      unique++
      run = 0
    }
    if (++run > longest) {
      longest = run
      mode = values[i]
    }
  }
  return { unique, mode: values.length > 1 && longest === 1 ? undefined : mode }
}

/**
 * 生成描述统计量
 * @param dataCols 数据列
 * @param dataRows 数据行
 */
export function describe(
  dataCols: Variable[],
  dataRows: DataRow[],
): {
  updatedCols: Variable[]
  updatedRows: DataRow[]
} {
  const count = dataRows.length
  const scratch = new Float64Array(dataCols.length ? count : 0)
  const updatedCols = dataCols.map<Variable>(
    ({
      name,
      missingValues,
      missingRange,
      missingMethod,
      missingRefer,
      subVars,
      derived,
      scored,
      reversed,
    }) => {
      const col = {
        name,
        missingValues,
        missingRange,
        missingMethod,
        missingRefer,
        subVars,
        derived,
        scored,
        reversed,
      }
      let valid = 0
      for (const row of dataRows) {
        const value = row[name]
        if (value === undefined) continue
        if (typeof value !== 'number')
          return { ...col, count, ...counts(dataRows, name), type: '称名或等级数据' }
        scratch[valid++] = value
      }
      if (!valid) return { ...col, count, missing: count, valid, unique: 0, type: '称名或等级数据' }
      const nums = scratch.subarray(0, valid)
      nums.sort()
      const { unique, mode } = frequencies(nums)
      const average = mean(nums)
      return {
        ...col,
        count,
        missing: count - valid,
        valid,
        unique,
        type: '等距或等比数据',
        min: nums[0],
        max: nums[valid - 1],
        mean: average,
        std: valid > 1 ? std(nums, true, average) : undefined,
        q1: quantile(nums, 0.25, true),
        q2: quantile(nums, 0.5, true),
        q3: quantile(nums, 0.75, true),
        mode,
      }
    },
  )
  return { updatedCols, updatedRows: dataRows }
}
