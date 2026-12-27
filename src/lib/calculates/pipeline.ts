import type { DataRow, Variable } from '../../types'
import { generator } from '../random'
import { transformData } from '../utils'
import { derive } from './derive'
import { describe } from './describe'
import { compileExpression } from './expression'
import { filter } from './filter'
import { missing } from './missing'

export function prepareRows(raw: Record<string, unknown>[]) {
  const columns = new Map<string, string>()
  const data = raw.map((row) => {
    const entries = Object.entries(row).map(([original, value]) => {
      const name = original.trim()
      if (!name) throw new Error('列名不能为空')
      if (columns.has(name) && columns.get(name) !== original) throw new Error('列名重复：' + name)
      columns.set(name, original)
      return [name, value]
    })
    return transformData(Object.fromEntries(entries))
  })
  if (!data.length || !columns.size) throw new Error('没有找到有效的数据行')
  return { data, cols: [...columns.keys()].map((name) => ({ name })) }
}

export function calculate(columns: Variable[], data: DataRow[], expression = '', seed = 2026) {
  const original = columns.filter((c) => !c.derived)
  // 只有插值、缺失编码和子变量会写入行。纯描述和筛选共享只读源行。
  const writes = original.some(
    (col) => col.missingMethod || col.missingValues?.length || col.missingRange || col.subVars,
  )
  const cleaned = writes ? missing(original, data).updatedRows : data
  const before = describe(original, cleaned).updatedCols
  const derived = derive(before, cleaned)
  const added = derived.updatedCols.filter((c) => c.derived)
  const dataCols = [...describe(added, cleaned).updatedCols, ...before]
  if (new Set(dataCols.map((col) => col.name)).size !== dataCols.length)
    throw new Error('子变量与已有变量重名')
  return { dataCols, dataRows: filter(dataCols, cleaned, expression, generator(seed)) }
}

export function columnValue(value: unknown, i: number) {
  if (typeof value !== 'number' && typeof value !== 'string' && value !== undefined)
    throw new Error('计算结果必须是数值、文本或缺失值')
  if (typeof value === 'number' && !Number.isFinite(value))
    throw new Error('第 ' + (i + 1) + ' 行计算结果无效')
  return value
}

export function computeColumn(
  name: string,
  expression: string,
  cols: Variable[],
  data: DataRow[],
  rows: DataRow[],
  seed = 2026,
) {
  if (!name) throw new Error('变量名不能为空')
  if (cols.some((c) => c.name === name)) throw new Error('变量名 ' + name + ' 已存在')
  const compute = compileExpression(expression, cols, generator(seed))
  const complete = rows.length === data.length ? rows : calculate(cols, data).dataRows
  return data.map((row, i) => {
    const value = columnValue(compute(complete[i]), i)
    return { [name]: value, ...row }
  })
}
