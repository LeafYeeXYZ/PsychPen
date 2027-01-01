import { tx } from '../../locale.ts'
import { Decoder } from './encoding.ts'
import {
  type Fields,
  MAX_BYTES,
  MAX_VALUES,
  invalid,
  readStruct,
  text,
  tooLarge,
} from './parquetMetadata.ts'
import { unsnappy } from './parquetSnappy.ts'
import { decodeBitPacked, decodeHybrid, decodeValues } from './parquetValues.ts'
import { finishSheet } from './prepare.ts'
import { asBuffer, type SheetBytes } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

type Row = Record<string, unknown>
type Field = {
  name: string
  definition: number
  repetition: number
  repeated: boolean
  children: Field[]
  collection?: 'list' | 'map'
}

type Column = {
  path: Field[]
  type: number
  typeLength: number
  convert?: (value: unknown) => unknown
}

function binary(value: unknown) {
  return value instanceof Uint8Array ? value : invalid()
}

function int64(value: unknown) {
  return typeof value === 'bigint' ? value : invalid()
}

function isRow(value: unknown): value is Row {
  return typeof value === 'object' && value !== null
}

function timestamp(value: bigint, units: bigint) {
  // Discard sub-millisecond fractions toward the beginning of the millisecond.
  return new Date(Number(value / units - (value % units < 0n ? 1n : 0n)))
}

function decimal(value: unknown, scale: number) {
  if (value instanceof Uint8Array) {
    if (!value.length || value.length > 128) invalid()
    let n = value[0] >= 128 ? -1n : 0n
    for (const b of value) n = (n << 8n) + BigInt(b)
    value = n
  }
  return Number(`${String(value)}e-${scale}`)
}

function conversion(field: Fields, logical: Fields | undefined, type: number): Column['convert'] {
  const legacy = field.get(6)
  if (logical?.has(5) || legacy === 5) {
    const scale = logical?.struct(5).number(1) ?? field.number(7, 0)
    if (![1, 2, 6, 7].includes(type)) invalid()
    return (v) => decimal(v, scale)
  }
  if (logical?.has(6) || legacy === 6) {
    if (type !== 1) invalid()
    return (v) => new Date(Number(v) * 86400000)
  }
  if (logical?.has(8) || legacy === 9 || legacy === 10) {
    if (type !== 2) invalid()
    const unit = logical?.struct(8).struct(2)
    const divisor = unit ? [...unit.keys()][0] : legacy === 9 ? 1 : 2
    const units = [1n, 1000n, 1000000n][divisor - 1] ?? invalid()
    return (v) => timestamp(int64(v), units)
  }
  if (type === 3)
    return (v) => {
      const b = binary(v)
      const view = new DataView(b.buffer, b.byteOffset, 12)
      const days = BigInt(view.getInt32(8, true) - 2440588)
      return timestamp(days * 86400000000000n + view.getBigInt64(0, true), 1000000n)
    }
  const integer = logical?.has(10) && logical.struct(10)
  if ((integer && integer.get(2) === false) || legacy === 13 || legacy === 14) {
    if (type === 1) return (v) => Number(v) >>> 0
    if (type === 2) return (v) => BigInt.asUintN(64, int64(v))
    invalid()
  }
  if (logical?.has(14)) {
    if (type !== 7 || field.number(2) !== 16) invalid()
    return (v) => {
      const hex = Array.from(binary(v), (b) => b.toString(16).padStart(2, '0')).join('')
      return [
        hex.slice(0, 8),
        hex.slice(8, 12),
        hex.slice(12, 16),
        hex.slice(16, 20),
        hex.slice(20),
      ].join('-')
    }
  }
  if (logical?.has(15)) {
    if (type !== 7 || field.number(2) !== 2) invalid()
    return (v) => {
      const [lo, hi] = binary(v)
      const exponent = (hi >> 2) & 31
      const fraction = (hi & 3) * 256 + lo
      const sign = hi & 128 ? -1 : 1
      if (exponent === 31) return fraction ? NaN : sign * Infinity
      return sign * (exponent ? 1024 + fraction : fraction) * 2 ** ((exponent || 1) - 25)
    }
  }
  if (logical?.has(12) || legacy === 19)
    return (v) => {
      try {
        return JSON.parse(text(v))
      } catch {
        invalid()
      }
    }
  if (logical?.has(13) || legacy === 20 || legacy === 21) return
  if (type === 6) {
    const decoder = new Decoder()
    return (v) => decoder.decode(binary(v))
  }
}

function schema(elements: Fields[]) {
  const columns: Column[] = []
  let index = 0
  function visit(path: Field[]): Field {
    if (path.length > 64) invalid()
    const info = elements[index++] ?? invalid()
    const logical = info.has(10) ? info.struct(10) : undefined
    if (logical) {
      const [kind] = logical.keys()
      if (logical.size !== 1 || !kind || kind === 9 || kind < 0 || kind > 15)
        throw new Error(tx('不支持此 Parquet 逻辑类型', 'Unsupported Parquet logical type'))
      logical.struct(kind)
      if (info.has(1) === (kind === 2 || kind === 3)) invalid()
    }
    const parent = path.at(-1)
    const mode = parent ? info.number(3) : 0
    if (mode > 2) invalid()
    const field: Field = {
      name: text(info.get(4)),
      definition: (parent?.definition ?? 0) + Number(mode !== 0),
      repetition: (parent?.repetition ?? 0) + Number(mode === 2),
      repeated: mode === 2,
      children: [],
    }
    const next = [...path, field]
    const count = info.number(5, 0)
    if (info.has(1)) {
      const type = info.number(1)
      const typeLength = info.number(2, 0)
      if (count || !parent || type > 7 || (type === 7 && !typeLength)) invalid()
      columns.push({
        path: next.slice(1),
        type,
        typeLength,
        convert: conversion(info, logical, type),
      })
    } else {
      const names = new Set<string>()
      for (let i = 0; i < count; i++) {
        const child = visit(next)
        if (names.has(child.name)) invalid()
        names.add(child.name)
        field.children.push(child)
      }
      if (logical?.has(2) || info.get(6) === 1) field.collection = 'map'
      if (logical?.has(3) || info.get(6) === 3) field.collection = 'list'
      if (field.collection && (count !== 1 || !field.children[0].repeated)) invalid()
      if (!count && parent) invalid()
    }
    return field
  }
  const root = visit([])
  if (index !== elements.length || root.collection) invalid()
  return { columns, root }
}

function restore(field: Field, row: unknown): unknown {
  if (row === null) return null
  if (!isRow(row)) invalid()
  for (const child of field.children) {
    if (!Object.hasOwn(row, child.name)) invalid()
    if (!child.children.length) continue
    const value = row[child.name]
    if (child.repeated) {
      if (!Array.isArray(value)) invalid()
      for (let i = 0; i < value.length; i++) value[i] = restore(child, value[i])
    } else row[child.name] = restore(child, value)
  }
  if (!field.collection) return row
  const [group] = field.children
  const items = row[group.name]
  if (!Array.isArray(items)) invalid()
  const [key, value] = group.children
  if (field.collection === 'map') {
    if (!key || !value || group.children.length !== 2) invalid()
    return Object.fromEntries(items.map((item) => [item[key.name], item[value.name]]))
  }
  // A legacy two-level list stores the repeated element directly.
  if (
    group.children.length !== 1 ||
    key.repeated ||
    group.name === 'array' ||
    group.name === field.name + '_tuple'
  )
    return items
  return items.map((item) => item[key.name])
}

// A repetition level identifies which repeated ancestor starts its next
// element. Each leaf traverses the same row and array positions independently.
function writer(path: Field[], rows: Row[]) {
  const repeated = path.filter((part) => part.repeated)
  const indices = new Uint32Array(repeated.length + 1)
  let row = -1
  let previous = 0
  return {
    write(rep: number, def: number, value: unknown) {
      if (rep === 0) {
        if (++row >= rows.length) invalid()
      } else {
        const group = repeated[rep - 1]
        if (!group || group.definition > Math.min(previous, def)) invalid()
        indices[rep]++
      }
      previous = def
      if (repeated.length) indices.fill(0, rep + 1)
      let target = rows[row]
      for (const field of path) {
        let key = field.name
        if (key === '__proto__' && !Object.hasOwn(target, key))
          Object.defineProperty(target, key, {
            value: undefined,
            writable: true,
            enumerable: true,
            configurable: true,
          })
        if (field.repeated) {
          if (!Object.hasOwn(target, key) || target[key] === undefined) target[key] = []
          const array = target[key]
          if (!Array.isArray(array) || !isRow(array)) invalid()
          if (def < field.definition) {
            if (array.length) invalid()
            return
          }
          target = array
          key = String(indices[field.repetition])
        }
        if (def < field.definition || !field.children.length) {
          if (field.children.length && Object.hasOwn(target, key) && target[key] != null) invalid()
          target[key] = value
          return
        }
        if (!Object.hasOwn(target, key) || target[key] === undefined) target[key] = {}
        const group = target[key]
        if (!isRow(group)) invalid()
        target = group
      }
    },
    finish() {
      if (row + 1 !== rows.length) invalid()
    },
  }
}

function dataPage(
  data: Uint8Array,
  header: Fields,
  v2: boolean,
  leaf: Field,
  decompress: (data: Uint8Array, offset: number) => Uint8Array,
) {
  const count = header.number(1)
  let pos = 0
  function take(size: number) {
    if (size > data.length - pos) invalid()
    pos += size
    return data.subarray(pos - size, pos)
  }
  function levels(max: number, id: number) {
    const width = Math.ceil(Math.log2(max + 1))
    if (v2) {
      const size = header.number(id + 2)
      if (!width && size) invalid()
      if (width) return decodeHybrid(take(size), width, count)
    } else if (width) {
      const encoding = header.number(id)
      if (encoding === 4) return decodeBitPacked(take(Math.ceil((count * width) / 8)), width, count)
      if (encoding !== 3) invalid()
      const prefix = take(4)
      const size = new DataView(prefix.buffer, prefix.byteOffset, 4).getUint32(0, true)
      return decodeHybrid(take(size), width, count)
    }
  }
  const repetitions = levels(leaf.repetition, 4)
  const definitions = levels(leaf.definition, 3)
  let present = count
  if (definitions)
    for (const def of definitions) {
      if (def > leaf.definition) invalid()
      if (def < leaf.definition) present--
    }
  if (v2) {
    if (header.number(2) !== count - present || repetitions?.[0]) invalid()
    const rows = repetitions?.reduce((n, r) => n + Number(r === 0), 0) ?? count
    if (rows !== header.number(3)) invalid()
  }
  const values = data.subarray(pos)
  return { repetitions, definitions, present, values: v2 ? decompress(values, pos) : values }
}

function readColumn(
  bytes: Uint8Array,
  chunk: Fields,
  column: Column,
  rows: Row[],
  budget: { bytes: number; values: number },
) {
  if ((chunk.has(1) && text(chunk.get(1))) || chunk.has(8) || chunk.has(9))
    throw new Error(
      tx('不支持外部或加密的 Parquet 列', 'External or encrypted Parquet columns are unsupported'),
    )
  const info = chunk.struct(3)
  const { path, convert } = column
  const names = info.list(3)
  if (
    info.number(1) !== column.type ||
    names.length !== path.length ||
    names.some((name, i) => text(name) !== path[i].name)
  )
    invalid()
  const codec = info.number(4)
  if (codec !== 0 && codec !== 1)
    throw new Error(
      tx(
        '请使用未压缩或采用 Snappy 压缩的 Parquet 文件',
        'Use an uncompressed or Snappy-compressed Parquet file',
      ),
    )
  let remaining = info.number(5)
  budget.values -= remaining
  if (budget.values < 0) tooLarge()
  if (remaining < rows.length) invalid()
  let pos = info.number(11, info.number(9))
  const end = pos + info.number(7)
  if (pos < 4 || end > bytes.length) invalid()
  let dictionary: unknown[] | undefined
  const leaf = path[path.length - 1]
  // Flat columns have exactly one position per row, including nulls.
  const flat = path.length === 1 && !leaf.repeated && leaf.name !== '__proto__'
  if (flat && remaining !== rows.length) invalid()
  const output = flat ? undefined : writer(path, rows)
  while (remaining) {
    const { fields: page, size } = readStruct(bytes.subarray(pos, end))
    const kind = page.number(1)
    const raw = page.number(2)
    budget.bytes -= raw
    if (budget.bytes < 0) tooLarge()
    pos += size
    const next = pos + page.number(3)
    if (next > end) invalid()
    let body = bytes.subarray(pos, next)
    pos = next
    if (kind === 1) continue
    if (![0, 2, 3].includes(kind)) invalid()
    const v2 = kind === 3
    const header = page.struct(5 + kind)
    const count = header.number(1)
    const compressed = codec === 1 && (!v2 || header.get(7) !== false)
    function decompress(data: Uint8Array, offset: number) {
      if (raw < offset) invalid()
      if (compressed) return unsnappy(data, raw - offset)
      if (data.length !== raw - offset) invalid()
      return data
    }
    // V2 stores both level streams outside the compressed value block.
    if (!v2) body = decompress(body, 0)
    if (kind === 2) {
      if (dictionary || remaining !== info.number(5) || ![0, 2].includes(header.number(2)))
        invalid()
      if (count > MAX_VALUES) tooLarge()
      dictionary = decodeValues(body, count, 0, column)
      if (convert) dictionary = dictionary.map(convert)
      continue
    }
    if (count > remaining) invalid()
    const { repetitions, definitions, present, values } = dataPage(
      body,
      header,
      v2,
      leaf,
      decompress,
    )
    const encoding = header.number(v2 ? 4 : 2)
    const decoded = decodeValues(values, present, encoding, column, dictionary)
    const transform = encoding === 2 || encoding === 8 ? undefined : convert
    let j = 0
    for (let i = 0; i < count; i++) {
      const def = definitions?.[i] ?? 0
      let value: unknown = null
      if (def === leaf.definition) {
        value = decoded[j++]
        if (transform) value = transform(value)
      }
      if (output) output.write(repetitions?.[i] ?? 0, def, value)
      else rows[rows.length - remaining + i][leaf.name] = value
    }
    remaining -= count
  }
  output?.finish()
}

/**
 * Read uncompressed or Snappy-compressed Parquet data in row-group order. In raw mode INT64 values can be bigint and nested columns can contain objects or lists.
 *
 * 按行组顺序读取未压缩或采用 Snappy 压缩的 Parquet 数据。原始模式下 INT64 值可以是 bigint，嵌套列可包含对象或列表。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - Parquet file bytes.
 *
 * Parquet 文件的字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the file is malformed or uses an unsupported feature. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 文件损坏或使用了不支持的特性时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export function readParquet<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Sheet<Raw> {
  const file = asBuffer(source)
  const view = new DataView(file)
  const length = file.byteLength
  if (length < 12 || view.getUint32(0) !== 0x50415231 || view.getUint32(length - 4) !== 0x50415231)
    invalid()
  const footerSize = view.getUint32(length - 8, true)
  const start = length - 8 - footerSize
  if (start < 4) invalid()
  const { fields: footer, size } = readStruct(new Uint8Array(file, start, footerSize))
  if (size !== footerSize || footer.has(8)) invalid()
  const { root, columns } = schema(footer.structs(2))
  const nested = root.children.some((field) => field.children.length)
  const total = footer.number(3)
  if (total && !columns.length) invalid()
  if (total > 2 ** 21 || total * columns.length > MAX_VALUES) tooLarge()
  const bytes = new Uint8Array(file, 0, start)
  const budget = { bytes: MAX_BYTES, values: MAX_VALUES }
  const result: Row[] = []
  for (const group of footer.structs(4)) {
    const count = group.number(3)
    const chunks = group.structs(1)
    if (result.length + count > total || chunks.length !== columns.length) invalid()
    if (!count) continue
    const rows = Array.from({ length: count }, () => ({}))
    for (const [i, chunk] of chunks.entries()) readColumn(bytes, chunk, columns[i], rows, budget)
    for (const row of rows) {
      if (nested) restore(root, row)
      result.push(row)
    }
  }
  if (result.length !== total) invalid()
  return finishSheet(result, options)
}
