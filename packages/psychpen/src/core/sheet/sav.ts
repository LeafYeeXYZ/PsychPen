// Adapted from mhermher/savvy via PsychSheet. Copyright (c) 2020, mhermher.
// BSD-2-Clause. See licenses/savvy.txt.

import { tx } from '../../locale.ts'
import { Decoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { asBuffer, type SheetBytes } from './source.ts'
import type { ReadOptions, Sheet, SheetField } from './types.ts'

type Cell = string | number | null
interface Column {
  key: string
  width: number
  label?: string
  codes: (number | string)[]
  range?: [number, number]
  values?: SheetField['values']
}

/**
 * Read SPSS data and its variable dictionary. System missing values become undefined by default. User missing codes and ranges are recorded separately without replacing the stored values.
 *
 * 读取 SPSS 数据及变量字典。系统缺失默认记为 undefined，用户定义的缺失码和区间单独记录，保留原始取值。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - Uncompressed or bytecode-compressed SPSS system file bytes.
 *
 * 未压缩或采用字节码压缩的 SPSS 系统文件的字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the file is malformed or uses an unsupported feature. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 文件损坏或使用了不支持的特性时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export function readSav<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Sheet<Raw> & { fields: SheetField[] } {
  const file = asBuffer(source)
  const view = new DataView(file)
  const decoder = new Decoder()
  let offset = 0
  function take(size: number) {
    if (!Number.isSafeInteger(size) || size < 0 || size > file.byteLength - offset)
      throw new Error(
        tx('SAV 文件不完整或记录长度异常', 'Incomplete SAV file or invalid record length'),
      )
    const start = offset
    offset += size
    return start
  }
  function int() {
    return view.getInt32(take(4), true)
  }
  function count() {
    const value = int()
    if (value < 0) throw new Error(tx('SAV 记录数量异常', 'Invalid SAV record count'))
    return value
  }
  function text(start: number, length: number) {
    return decoder.decode(new Uint8Array(file, start, length))
  }
  take(176)
  if (text(0, 4) !== '$FL2') throw new Error(tx('无法识别 SAV 文件头', 'Unrecognized SAV header'))
  const compression = view.getInt32(72, true)
  const cases = view.getInt32(80, true)
  const bias = view.getFloat64(84, true)
  if (compression !== 0 && compression !== 1)
    throw new Error(tx('不支持这种 SPSS 压缩方式', 'Unsupported SPSS compression'))

  // Value labels refer to 8-byte slots. Long strings span multiple slots but form one variable.
  const columns: Column[] = []
  const slots = new Map<number, Column>()
  let record = int()
  for (let slot = 1; record === 2; slot++, record = int()) {
    const width = int()
    const labeled = int()
    const missing = int()
    take(8)
    const key = text(take(8), 8).trim()
    if (width === -1 && columns.length) continue
    if (width < 0 || width > 255 || missing < -3 || missing === -1 || missing > 3)
      throw new Error(tx('SAV 变量定义异常', 'Invalid SAV variable definition'))
    const column: Column = { key, width: Math.ceil(width / 8) * 8, codes: [] }
    if (labeled) {
      const length = count()
      column.label = text(take(Math.ceil(length / 4) * 4), length).trim() || undefined
    }
    if (missing < 0) {
      if (width)
        throw new Error(
          tx(
            '请为 SAV 文本变量指定离散的缺失值',
            'Use discrete missing values for SAV text variables',
          ),
        )
      column.range = [view.getFloat64(take(8), true), view.getFloat64(take(8), true)]
    }
    const codes = missing < 0 ? -missing - 2 : missing
    for (let i = 0; i < codes; i++) {
      column.codes.push(width ? text(take(8), 8).trimEnd() : view.getFloat64(take(8), true))
    }
    slots.set(slot, column)
    columns.push(column)
  }
  if (cases < 0 || !columns.length)
    throw new Error(tx('无法确定 SPSS 数据行数或字段', 'Unknown SPSS row count or fields'))

  function readLevels() {
    const n = count()
    const numeric = new Map<number, string>()
    const strings = new Map<string, string>()
    for (let i = 0; i < n; i++) {
      const start = take(8)
      const length = view.getUint8(take(1))
      const label = text(take(Math.ceil((length + 1) / 8) * 8 - 1), length).trim()
      numeric.set(view.getFloat64(start, true), label)
      strings.set(text(start, 8).replace(/[\0 ]+$/g, ''), label)
    }
    if (int() !== 4)
      throw new Error(tx('SAV 值标签缺少关联变量', 'SAV value label has no associated variable'))
    const size = count()
    const numbers = [...numeric],
      labels = [...strings]
    for (let i = 0; i < size; i++) {
      const col = slots.get(int())
      if (col) col.values = col.width ? labels : numbers
    }
  }

  const names = new Map<string, string>()
  const scales: SheetField['scale'][] = []
  const levels = [undefined, 'nominal', 'ordinal', 'scale'] as const
  let little = true
  let systemMissing = -Number.MAX_VALUE
  function extension() {
    const type = int()
    const size = count()
    const n = count()
    const length = size * n
    const start = take(length)
    if (type === 3) {
      if (length !== 32) throw new Error(tx('SAV 整数编码记录异常', 'Invalid SAV integer encoding'))
      little = view.getInt32(start + 24, true) !== 1
    } else if (type === 4) {
      if (length !== 24)
        throw new Error(tx('SAV 浮点编码记录异常', 'Invalid SAV floating-point encoding'))
      systemMissing = view.getFloat64(start, true)
    } else if (type === 11) {
      if (size !== 4 || n % 3)
        throw new Error(tx('SAV 测量尺度记录异常', 'Invalid SAV measurement level'))
      for (let i = start; i < start + length; i += 12) {
        const value = view.getInt32(i, true)
        scales.push(levels[value])
      }
    } else if (type === 13) {
      for (const item of text(start, length).split('\t')) {
        const i = item.indexOf('=')
        if (i > 0) names.set(item.slice(0, i), item.slice(i + 1))
      }
    }
  }
  for (; record !== 999; record = int()) {
    if (record === 3) readLevels()
    else if (record === 6) take(count() * 80)
    else if (record === 7) extension()
    else throw new Error(tx('不支持的 SAV 字典记录', 'Unsupported SAV dictionary record'))
  }
  take(4)
  const fields: SheetField[] = columns.map(({ key, label, values, codes, range }, i) => ({
    name: (names.get(key) || key).trim(),
    label,
    scale: scales[i],
    values,
    codes,
    range,
  }))
  if (new Set(fields.map((f) => f.name)).size !== fields.length)
    throw new Error(tx('SAV 变量名重复', 'Duplicate SAV variable name'))

  // Each block has eight command bytes followed by one 8-byte payload per code 253.
  let command = 0,
    end = 0
  function nextCode() {
    for (;;) {
      if (command === end) {
        command = take(8)
        end = command + 8
      }
      const value = view.getUint8(command++)
      if (value) return value
    }
  }
  function readNumber() {
    if (compression) {
      const code = nextCode()
      if (code === 255) return null
      if (code < 252) return code - bias
      if (code !== 253)
        throw new Error(
          tx('SAV 数值压缩码异常或记录提前结束', 'Invalid SAV numeric code or truncated record'),
        )
    }
    const value = view.getFloat64(take(8), little)
    return value === systemMissing ? null : value
  }
  const scratch = new Uint8Array(256)
  function readString(width: number) {
    if (!compression) return text(take(width), width).trimEnd()
    // A multibyte character can span blocks, so decode only after assembling the whole string.
    for (let i = 0; i < width; i += 8) {
      const code = nextCode()
      if (code === 253) scratch.set(new Uint8Array(file, take(8), 8), i)
      else if (code === 254) scratch.fill(32, i, i + 8)
      else if (code === 255) return null
      else throw new Error(tx('无效的 SPSS 字符串压缩码', 'Invalid SPSS string compression code'))
    }
    return decoder.decode(scratch.subarray(0, width)).trimEnd()
  }
  const entries = fields.map((field): [string, Cell] => [field.name, null])
  const rows: Record<string, Cell>[] = []
  for (let i = 0; i < cases; i++) {
    for (let j = 0; j < columns.length; j++) {
      const width = columns[j].width
      entries[j][1] = width ? readString(width) : readNumber()
    }
    rows.push(Object.fromEntries(entries))
  }
  return { ...finishSheet(rows, options), fields }
}
