import type { DataRow, Variable } from '../../types.ts'
import { max, mean, min, mode, quantile, std } from '../statistics'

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
    ({ name, missingValues, missingMethod, missingRefer, subVars, derived }) => {
      const col = { name, missingValues, missingMethod, missingRefer, subVars, derived }
      // 原始数据
      const data = dataRows.map((row) => row[col.name])
      // 基础统计量
      const count = data.length
      const missing = data.filter((v) => v === undefined).length
      const valid = count - missing
      const unique = new Set(data.filter((v) => v !== undefined)).size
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
