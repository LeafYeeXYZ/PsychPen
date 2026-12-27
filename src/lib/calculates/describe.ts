import type { DataRow, Variable } from '../../types.ts'
import { max, mean, min, mode, quantile, std } from '../statistics'

function counts(values: DataRow[string][]) {
  let valid = 0
  const levels = new Set<string | number>()
  for (const value of values) {
    if (value === undefined) continue
    valid++
    levels.add(value)
  }
  return { valid, missing: values.length - valid, unique: levels.size }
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
  const result = counts(rows.map((row) => row[name]))
  columns.set(name, result)
  return result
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
  const updatedCols = dataCols.map(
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
      // 原始数据
      const data = dataRows.map((row) => row[col.name])
      // 基础统计量
      const count = data.length
      const { valid, missing, unique } = counts(data)
      let type: '称名或等级数据' | '等距或等比数据' = '称名或等级数据'
      if (
        data.every((v) => v === undefined || typeof v === 'number') &&
        data.some((v) => typeof v === 'number')
      ) {
        type = '等距或等比数据'
        const nums = data.filter((v) => typeof v === 'number')
        nums.sort((a, b) => a - b)
        const _mean = mean(nums)
        return {
          ...col,
          count,
          missing,
          valid,
          unique,
          type,
          min: min(nums, true),
          max: max(nums, true),
          mean: _mean,
          std: valid > 1 ? std(nums, true, _mean) : undefined,
          q1: quantile(nums, 0.25, true),
          q2: quantile(nums, 0.5, true),
          q3: quantile(nums, 0.75, true),
          mode: mode(nums),
        }
      }
      return { ...col, count, missing, valid, unique, type }
    },
  )
  return { updatedCols, updatedRows: dataRows }
}
