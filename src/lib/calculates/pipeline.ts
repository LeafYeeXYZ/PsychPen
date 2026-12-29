import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'
import { generator } from '../random'
import { derive } from './derive'
import { describe } from './describe'
import { compileExpression } from './expression'
import { filter } from './filter'
import { missing } from './missing'

const limit = Number.MAX_SAFE_INTEGER / 10000
function cell(value: unknown): DataRow[string] {
  if (value == null) return undefined
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return undefined
    if (/^[-+]?0\d+$/.test(text)) return value
  }
  if (typeof value === 'object')
    return value instanceof Date
      ? value.toISOString()
      : JSON.stringify(value, (_, v: unknown) => (typeof v === 'bigint' ? String(v) : v))
  const n = Number(value)
  if (Math.abs(n) <= limit) return n
  return typeof value === 'string' || typeof value === 'bigint' || typeof value === 'number'
    ? String(value)
    : undefined
}

export function prepareRows(raw: Record<string, unknown>[]) {
  const columns = new Map<string, string>()
  const data = raw.map((row) => {
    // fromEntries preserves column names such as __proto__ as own properties.
    return Object.fromEntries(
      Object.entries(row).map(([original, value]) => {
        const name = original.trim()
        if (!name) throw new Error(tx('请填写空白列的列名', 'Name all columns'))
        const known = columns.get(name)
        if (known === undefined) columns.set(name, original)
        else if (known !== original)
          throw new Error(tx('列名重复：{0}', 'Duplicate column name: {0}', name))
        return [name, cell(value)]
      }),
    )
  })
  if (!data.length || !columns.size)
    throw new Error(tx('没有找到有效的数据行', 'No valid data rows found'))
  return { data, cols: [...columns.keys()].map((name) => ({ name })) }
}

export function calculate(columns: Variable[], data: DataRow[], expression = '', seed = 2026) {
  const original = columns.filter((c) => !c.derived)
  // Descriptive statistics and filters can share source rows. Imputation and derivation need copies.
  const writes = original.some(
    (col) => col.missingMethod || col.missingValues?.length || col.missingRange || col.subVars,
  )
  const cleaned = writes ? missing(original, data).updatedRows : data
  const before = describe(original, cleaned).updatedCols
  const derived = derive(before, cleaned)
  const added = derived.updatedCols.filter((c) => c.derived)
  const dataCols = [...describe(added, cleaned).updatedCols, ...before]
  if (new Set(dataCols.map((col) => col.name)).size !== dataCols.length)
    throw new Error(
      tx('子变量与已有变量重名', 'A derived column has the same name as an existing variable'),
    )
  return {
    dataCols,
    unfiltered: cleaned,
    dataRows: applyFilter(dataCols, cleaned, expression, seed),
  }
}

export function applyFilter(cols: Variable[], rows: DataRow[], expression: string, seed: number) {
  return filter(cols, rows, expression, generator(seed))
}

export function columnValue(value: unknown, i: number) {
  if (typeof value !== 'number' && typeof value !== 'string' && value !== undefined)
    throw new Error(
      tx(
        '计算结果必须是数值、文本或缺失值',
        'The result must be a number, text or a missing value',
      ),
    )
  if (typeof value === 'number' && !Number.isFinite(value))
    throw new Error(tx('第 {0} 行计算结果无效', 'Invalid result in row {0}', i + 1))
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
  if (!name) throw new Error(tx('请填写变量名', 'Enter a variable name'))
  if (cols.some((c) => c.name === name))
    throw new Error(tx('变量名 {0} 已存在', 'Variable {0} already exists', name))
  const compute = compileExpression(expression, cols, generator(seed))
  const complete = rows.length === data.length ? rows : calculate(cols, data).dataRows
  return data.map((row, i) => {
    const value = columnValue(compute(complete[i]), i)
    return { [name]: value, ...row }
  })
}
