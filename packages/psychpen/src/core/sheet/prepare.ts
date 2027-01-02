import { tx } from '../../locale.ts'
import { paddedInteger } from '../missingCode.ts'
import { jsonValue, columnNames } from './rows.ts'
import type { Sheet, SheetRow, ReadOptions } from './types.ts'

const limit = Number.MAX_SAFE_INTEGER / 10000
function cell(value: unknown): SheetRow[string] {
  if (value == null) return undefined
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) return undefined
    if (paddedInteger.test(text)) return value
  }
  if (typeof value === 'object')
    return value instanceof Date ? value.toISOString() : JSON.stringify(value, jsonValue)
  const n = Number(value)
  if (Math.abs(n) <= limit) return n
  return typeof value === 'string' || typeof value === 'bigint' || typeof value === 'number'
    ? String(value)
    : undefined
}

/**
 * Prepare records for analysis using the same rules as the file readers. Trim column names and infer each cell independently. Blank values become missing, booleans become 0 or 1, dates become ISO strings and nested values become JSON text. Integer strings with leading zeros and numbers with absolute value above Number.MAX_SAFE_INTEGER / 10000 remain text.
 *
 * 按文件读取器的规则整理记录，去除列名两端的空白，逐个单元格识别类型。空白值记为缺失，布尔值转为 0 或 1，日期转为 ISO 字符串，嵌套值转为 JSON 文本。带前导零的整数字符串和绝对值超过 Number.MAX_SAFE_INTEGER / 10000 的数值按文本保留。
 *
 * @param records - Input rows, left unchanged.
 *
 * 输入记录，不修改原数据。
 * @returns Converted rows and columns in order of first appearance.
 *
 * 转换后的数据行及按首次出现顺序排列的列。
 * @throws If there are no data rows or columns, or trimmed column names are empty or collide.
 *
 * 没有数据行或列，或去除两端空白后列名为空或重复时抛出错误。
 */
export function prepareRows(records: readonly Record<string, unknown>[]): Sheet {
  return finishSheet(records.map((row) => ({ ...row })))
}

// Parsers own these records. Convert cells in place to avoid a second table for large files.
export function finishSheet<Raw extends boolean = false>(
  rows: Record<string, unknown>[],
  options?: ReadOptions<Raw>,
  header?: string[],
): Sheet<Raw>
export function finishSheet(
  rows: Record<string, unknown>[],
  options?: ReadOptions,
  header = columnNames(rows),
): Sheet<boolean> {
  if (options?.raw) return { rows, cols: header.map((name) => ({ name })) }
  if (!rows.length || !header.length)
    throw new Error(tx('没有找到有效的数据行', 'No valid data rows found'))
  const names = new Set<string>()
  let rename = false
  for (const original of header) {
    const name = original.trim()
    if (!name) throw new Error(tx('请填写空白列的列名', 'Name all columns'))
    if (names.has(name)) throw new Error(tx('列名重复：{0}', 'Duplicate column name: {0}', name))
    names.add(name)
    if (name !== original) rename = true
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]
    const keys = Object.keys(row)
    if (rename) rows[i] = Object.fromEntries(keys.map((key) => [key.trim(), cell(row[key])]))
    else for (const key of keys) row[key] = cell(row[key])
  }
  return { rows, cols: [...names].map((name) => ({ name })) }
}
