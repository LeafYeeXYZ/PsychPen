import { tx } from '../../locale.ts'
import { Decoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { sheetRows } from './rows.ts'
import { asBuffer, type SheetBytes } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

function invalid(): never {
  throw new Error(tx('XLS 文件不完整或格式异常', 'Incomplete or invalid XLS workbook'))
}

const u16 = (v: DataView, offset: number) => v.getUint16(offset, true)
const u32 = (v: DataView, offset: number) => v.getUint32(offset, true)
function part(v: DataView, offset: number, size: number) {
  if (offset < 0 || size < 0 || offset + size > v.byteLength) invalid()
  return new DataView(v.buffer, v.byteOffset + offset, size)
}

const end = 0xfffffffe
const free = 0xffffffff

// Compound files use one allocation table for normal streams and another for small streams.
function workbook(file: DataView) {
  if (u16(file, 0) === 0x0809) return file
  if (u32(file, 0) !== 0xe011cfd0 || u32(file, 4) !== 0xe11ab1a1) invalid()
  const shift = u16(file, 30)
  if ((shift !== 9 && shift !== 12) || u16(file, 32) !== 6 || u16(file, 28) !== 0xfffe) invalid()
  const size = 2 ** shift
  const sector = (n: number) => part(file, (n + 1) * size, size)
  const fat: DataView[] = []
  const count = u32(file, 44)
  if (!count || count > file.byteLength / size) invalid()
  let difat = part(file, 76, 109 * 4)
  let extra = u32(file, 68)
  while (fat.length < count) {
    for (let i = 0; i < difat.byteLength && fat.length < count; i += 4)
      fat.push(sector(u32(difat, i)))
    if (fat.length < count) {
      const page = sector(extra)
      extra = u32(page, size - 4)
      difat = part(page, 0, size - 4)
    }
  }
  const next = (n: number) => {
    const page = fat[Math.floor((n * 4) / size)]
    return page ? u32(page, (n * 4) % size) : invalid()
  }
  function stream(first: number, length?: number, mini?: { data: DataView; fat: DataView }) {
    const unit = mini ? 64 : size
    const seen = new Set<number>()
    const pages: DataView[] = []
    for (let id = first; id !== end; id = mini ? u32(mini.fat, id * 4) : next(id)) {
      if (seen.has(id) || (length !== undefined && pages.length * unit >= length)) invalid()
      seen.add(id)
      pages.push(mini ? part(mini.data, id * unit, unit) : sector(id))
    }
    const bytes = length ?? pages.length * unit
    if (bytes > pages.length * unit) invalid()
    const out = new Uint8Array(bytes)
    for (const [i, page] of pages.entries()) {
      const used = Math.min(unit, bytes - i * unit)
      out.set(new Uint8Array(page.buffer, page.byteOffset, used), i * unit)
    }
    return new DataView(out.buffer)
  }

  const directory = stream(u32(file, 48))
  const root = part(directory, 0, 128)
  if (root.getUint8(66) !== 5) invalid()
  const decoder = new Decoder('utf-16le')
  const pending = [u32(root, 76)]
  const visited = new Set<number>()
  // Follow only siblings of the root's child, never an embedded object's workbook.
  while (pending.length) {
    const id = pending.pop()
    if (id === undefined || id === free) continue
    if (visited.has(id)) invalid()
    visited.add(id)
    const entry = part(directory, id * 128, 128)
    pending.push(u32(entry, 68), u32(entry, 72))
    if (entry.getUint8(66) !== 2) continue
    const length = u16(entry, 64)
    if (length > 64 || length < 2 || length % 2) invalid()
    const name = decoder.decode(new Uint8Array(entry.buffer, entry.byteOffset, length - 2))
    if (name.toLowerCase() === 'encryptedpackage') encrypted()
    if (!/^(?:workbook|book)$/i.test(name)) continue
    const start = u32(entry, 116)
    const bytes = u32(entry, 120)
    if (bytes >= 4096) return stream(start, bytes)
    return stream(start, bytes, {
      data: stream(u32(root, 116), u32(root, 120)),
      fat: stream(u32(file, 60), u32(file, 64) * size),
    })
  }
  return invalid()
}

function encrypted(): never {
  throw new Error(
    tx('请先在 Excel 中移除工作簿密码', 'Remove the workbook password in Excel first'),
  )
}

// BIFF's RK stores a signed integer or the top 30 bits of an IEEE double, optionally in cents.
const rkNumber = new DataView(new ArrayBuffer(8))
function rk(record: DataView, offset: number) {
  const bits = u32(record, offset)
  let value = bits >> 2
  if (!(bits & 2)) {
    rkNumber.setUint32(0, bits & ~3)
    value = rkNumber.getFloat64(0)
  }
  return bits & 1 ? value / 100 : value
}

function legacyDecoder(code: number) {
  const encodings: Record<number, string> = {
    874: 'windows-874',
    932: 'shift_jis',
    936: 'gbk',
    949: 'euc-kr',
    950: 'big5',
    10000: 'macintosh',
    65001: 'utf-8',
    32769: 'windows-1252',
  }
  const encoding = code >= 1250 && code <= 1258 ? 'windows-' + code : encodings[code]
  if (!encoding) throw new Error(tx('不支持此 XLS 文本编码', 'Unsupported XLS text encoding'))
  return new Decoder(encoding)
}

function parseBook(book: DataView) {
  let position = 0
  function next() {
    const id = u16(book, position)
    const length = u16(book, position + 2)
    const data = part(book, position + 4, length)
    position += length + 4
    if (id === 0x002f) encrypted()
    return { id, data }
  }

  const bof = next()
  if (bof.id !== 0x0809 || u16(bof.data, 2) !== 5) invalid()
  const version = u16(bof.data, 0)
  if (version !== 0x0600 && version !== 0x0500)
    throw new Error(tx('请将旧版工作簿另存为 XLSX', 'Resave the older workbook as XLSX'))
  const unicode = version === 0x0600
  let decoder = legacyDecoder(1252)
  const codes = new Uint16Array(4096)
  function strings(record: DataView, start: number) {
    let current = record
    let at = start
    function more() {
      const following = next()
      if (following.id !== 0x003c || !following.data.byteLength) invalid()
      current = following.data
      at = 0
    }
    return () => {
      if (at === current.byteLength) more()
      const length = u16(current, at)
      at += 2
      if (!unicode) return decoder.decode(part(current, at, length))
      const flags = current.getUint8(at++)
      const runs = flags & 8 ? u16(current, at) : 0
      if (flags & 8) at += 2
      const phonetics = flags & 4 ? u32(current, at) : 0
      if (flags & 4) at += 4
      let wide = flags & 1
      let text = ''
      for (let remaining = length; remaining > 0;) {
        // Only a continuation inside the text has a new character-width flag.
        if (at === current.byteLength) {
          more()
          wide = current.getUint8(at++) & 1
        }
        const width = wide ? 2 : 1
        const count = Math.min(
          remaining,
          codes.length,
          Math.floor((current.byteLength - at) / width),
        )
        if (!count) invalid()
        for (let i = 0; i < count; i++, at += width)
          codes[i] = wide ? u16(current, at) : current.getUint8(at)
        text += String.fromCharCode(...codes.subarray(0, count))
        remaining -= count
      }
      let skip = runs * 4 + phonetics
      while (skip > current.byteLength - at) {
        skip -= current.byteLength - at
        more()
      }
      at += skip
      return text
    }
  }

  let first: number | undefined
  const shared: string[] = []
  for (;;) {
    const { id, data } = next()
    if (id === 0x000a) break
    if (id === 0x0085 && first === undefined && data.getUint8(5) === 0) first = u32(data, 0)
    if (id === 0x0042 && !unicode) decoder = legacyDecoder(u16(data, 0))
    if (id === 0x00fc) {
      const count = u32(data, 4)
      const read = strings(data, 8)
      for (let i = 0; i < count; i++) shared.push(read())
    }
  }
  if (first === undefined) throw new Error(tx('未找到可读取的工作表', 'No readable worksheet'))
  if (first < position) invalid()
  position = first
  const sheet = next()
  if (sheet.id !== 0x0809 || u16(sheet.data, 2) !== 0x0010) invalid()
  const rows: unknown[][] = []
  let left = 256
  function set(row: number, column: number, value: unknown) {
    if (column >= 256 || (typeof value === 'number' && !Number.isFinite(value))) invalid()
    left = Math.min(column, left)
    const cells = (rows[row] ??= [])
    cells[column] = value
  }
  let pending: DataView | undefined
  let depth = 1
  while (depth) {
    const { id, data } = next()
    if (id === 0x0809) depth++
    if (id === 0x000a) depth--
    if (depth !== 1) continue
    const put = (value: unknown) => set(u16(data, 0), u16(data, 2), value)
    switch (id) {
      case 0x00fd: {
        const index = u32(data, 6)
        if (index >= shared.length) invalid()
        put(shared[index])
        break
      }
      case 0x0204:
      case 0x00d6:
        put(strings(data, 6)())
        break
      case 0x0203:
        put(data.getFloat64(6, true))
        break
      case 0x0205:
        if (!data.getUint8(7)) put(Boolean(data.getUint8(6)))
        break
      case 0x027e:
        put(rk(data, 6))
        break
      case 0x00bd: {
        const start = u16(data, 2)
        const last = u16(data, data.byteLength - 2)
        if (last < start || data.byteLength !== 6 + 6 * (last - start + 1)) invalid()
        for (let column = start; column <= last; column++)
          set(u16(data, 0), column, rk(data, 6 + 6 * (column - start)))
        break
      }
      case 0x0006:
        if (u16(data, 12) !== 0xffff) put(data.getFloat64(6, true))
        else if (data.getUint8(6) === 0) pending = data
        else if (data.getUint8(6) === 1) put(Boolean(data.getUint8(8)))
        break
      case 0x0207:
        if (!pending) invalid()
        set(u16(pending, 0), u16(pending, 2), strings(data, 0)())
        pending = undefined
        break
    }
  }
  if (pending) invalid()
  function* values() {
    for (const row of rows) if (row) yield left ? row.slice(left) : row
  }
  return sheetRows(values())
}

/**
 * Read the first worksheet of a binary Excel workbook using its first row as column names. Formulas use cached values.
 *
 * 读取二进制 Excel 工作簿的第一张表，首行作为列名。公式取已缓存的结果。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - Excel XLS file bytes.
 *
 * Excel XLS 文件的字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the file is malformed or uses an unsupported feature. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 文件损坏或使用了不支持的特性时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export function readXls<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Sheet<Raw> {
  const file = asBuffer(source)
  try {
    const { rows, header } = parseBook(workbook(new DataView(file)))
    return finishSheet(rows, options, header)
  } catch (error) {
    if (error instanceof RangeError) invalid()
    throw error
  }
}
