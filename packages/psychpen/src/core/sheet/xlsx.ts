import { tx } from '../../locale.ts'
import { openZip, ZipSizeError } from '../../zip.ts'
import { Decoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { sheetRows } from './rows.ts'
import { asBuffer, type SheetBytes } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

function invalid(): never {
  throw new Error(tx('XLSX 工作簿不完整或格式无效', 'Incomplete or invalid XLSX workbook'))
}

// Follow only workbook links. In particular, never inflate images or other worksheets.
function archive(file: ArrayBuffer) {
  let parts: ReturnType<typeof openZip>
  try {
    parts = openZip(file)
  } catch {
    invalid()
  }
  let remaining = 256 * 1024 * 1024
  return async (path: string, metadata = false) => {
    if (!parts.has(path)) return
    try {
      const data = await parts.read(
        path,
        metadata ? Math.min(remaining, 8 * 1024 * 1024) : remaining,
      )
      remaining -= data.length
      const encoding = data[0] === 255 ? 'utf-16le' : data[0] === 254 ? 'utf-16be' : 'utf-8'
      return new Decoder(encoding, { fatal: true }).decode(data)
    } catch (error) {
      if (error instanceof ZipSizeError)
        throw new Error(
          tx('XLSX 工作表或共享文本过大', 'The XLSX worksheet or string table is too large'),
          { cause: error },
        )
      invalid()
    }
  }
}

function decode(text: string) {
  if (!text.includes('&')) return text
  return text.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);|&/g, (_, key: string) => {
    switch (key) {
      case 'amp':
        return '&'
      case 'lt':
        return '<'
      case 'gt':
        return '>'
      case 'quot':
        return '"'
      case 'apos':
        return "'"
      default: {
        if (!key) invalid()
        const code = Number(key.slice(1).replace(/^x/, '0x'))
        if (!code || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) invalid()
        return String.fromCodePoint(code)
      }
    }
  })
}

function unescapeExcel(text: string) {
  return text.replace(/_x([\da-fA-F]{4})_/g, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  )
}

interface Reader {
  open?(name: string, attrs: Record<string, string>, parent: string): void
  close?(name: string): void
  text?(value: string, name: string, parent: string): void
}

// Neither Workers nor Node provide DOMParser. Scan once without constructing a DOM.
// Only built-in XML entities are allowed, never declarations or external entities.
function scan(xml: string | undefined, root: string, reader: Reader) {
  if (!xml) invalid()
  const tag = /<(\/?)([\w:.-]+)/y
  const attr = /\s+([\w:.-]+)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y
  const end = /\s*(\/?)>/y
  const stack: string[] = []
  const names: string[] = []
  let found = false
  let pos = 0
  while (pos < xml.length) {
    if (xml[pos] !== '<') {
      const next = xml.indexOf('<', pos)
      const value = xml.slice(pos, next < 0 ? xml.length : next)
      if (!stack.length && value.trim()) invalid()
      reader.text?.(decode(value), names.at(-1) ?? '', names.at(-2) ?? '')
      pos += value.length
      continue
    }
    if (xml.startsWith('<!', pos) || xml.startsWith('<?', pos)) {
      const cdata = xml.startsWith('<![CDATA[', pos)
      let delimiter: string
      if (cdata && stack.length) delimiter = ']]>'
      else if (xml.startsWith('<!--', pos)) delimiter = '-->'
      else if (xml[pos + 1] === '?') delimiter = '?>'
      else invalid()
      const next = xml.indexOf(delimiter, pos + 2)
      if (next < 0) invalid()
      if (cdata) reader.text?.(xml.slice(pos + 9, next), names.at(-1) ?? '', names.at(-2) ?? '')
      pos = next + delimiter.length
      continue
    }
    tag.lastIndex = pos
    const match = tag.exec(xml)
    if (!match) invalid()
    const [, closing, qualified] = match
    const name = qualified.slice(qualified.lastIndexOf(':') + 1)
    pos = tag.lastIndex
    const attrs: Record<string, string> = {}
    if (!closing) {
      if (!stack.length && (found || name !== root)) invalid()
      if (stack.length > 128) invalid()
      found = true
      while (true) {
        attr.lastIndex = pos
        const a = attr.exec(xml)
        if (!a) break
        if (Object.hasOwn(attrs, a[1])) invalid()
        attrs[a[1]] = decode(a[2] ?? a[3])
        pos = attr.lastIndex
      }
      reader.open?.(name, attrs, names.at(-1) ?? '')
      stack.push(qualified)
      names.push(name)
    }
    end.lastIndex = pos
    const finish = end.exec(xml)
    if (!finish || (closing && finish[1])) invalid()
    pos = end.lastIndex
    if (closing || finish[1]) {
      if (stack.pop() !== qualified) invalid()
      names.pop()
      reader.close?.(name)
    }
  }
  if (!found || stack.length) invalid()
}

function relationships(xml: string, base: string) {
  const result = new Map<string, { type: string; path: string }>()
  scan(xml, 'Relationships', {
    open(name, { Id, Target, Type, TargetMode }) {
      if (name !== 'Relationship' || TargetMode === 'External') return
      if (!Id || !Target || !Type || result.has(Id)) invalid()
      const segments = Target.startsWith('/') ? [] : base.split('/').slice(0, -1)
      for (const item of Target.split('/')) {
        if (item === '..') {
          if (!segments.pop()) invalid()
        } else if (item && item !== '.') segments.push(item)
      }
      result.set(Id, { type: Type.slice(Type.lastIndexOf('/') + 1), path: segments.join('/') })
    },
  })
  return result
}

function sharedStrings(xml: string | undefined) {
  const strings: string[] = []
  let value = ''
  scan(xml, 'sst', {
    text(text, name, parent) {
      if (name === 't' && (parent === 'si' || parent === 'r')) value += text
    },
    close(name) {
      if (name === 'si') {
        strings.push(unescapeExcel(value))
        value = ''
      }
    },
  })
  return strings
}

function column(ref: string) {
  const address = /^([a-z]{1,3})([1-9]\d{0,6})$/i.exec(ref)
  if (!address || Number(address[2]) > 1048576) invalid()
  let n = 0
  for (const letter of address[1].toUpperCase()) {
    n = n * 26 + letter.charCodeAt(0) - 64
  }
  return n - 1
}

function cell(type: string, value: string, strings: string[], date1904: boolean) {
  if (type === 'inlineStr' || type === 'str') return unescapeExcel(value)
  value = value.trim()
  if (type === 'e' || !value) return
  if (type === 'b') {
    if (value === '1' || value === 'true') return true
    if (value === '0' || value === 'false') return false
    invalid()
  }
  if (type === 's') {
    if (!/^\d+$/.test(value)) invalid()
    return strings[Number(value)] ?? invalid()
  }
  if (type === 'd') {
    const time = /^\d\d:\d\d/.test(value)
    let iso = time ? '1970-01-01T' + value : value
    if (!/^\d{4}-\d\d-\d\d(?:T|$)/.test(iso)) invalid()
    if (iso.includes('T') && !/(Z|[+-]\d\d:\d\d)$/.test(iso)) iso += 'Z'
    const days = Date.parse(iso) / 86400000
    if (!Number.isFinite(days)) invalid()
    if (time) return days
    if (date1904) return days + 24107
    // Excel's 1900 calendar includes a fictitious February 29.
    const serial = days + 25569
    return serial < 61 ? serial - 1 : serial
  }
  const number = Number(value)
  if (type !== 'n' || !Number.isFinite(number) || /^0[xob]/i.test(value)) invalid()
  return number
}

/**
 * Read the first worksheet, using its first row as column names and cached values for formulas. Dates use the workbook’s serial date system.
 *
 * 读取第一张工作表，首行作为列名，公式取缓存值。日期按工作簿的日期系统读取为序列值。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param source - Excel XLSX file bytes.
 *
 * Excel XLSX 文件的字节数据。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If the file is malformed or uses an unsupported feature. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 文件损坏或使用了不支持的特性时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export async function readXlsx<Raw extends boolean = false>(
  source: SheetBytes,
  options?: ReadOptions<Raw>,
): Promise<Sheet<Raw>> {
  const file = asBuffer(source)
  const read = archive(file)
  const links = await read('_rels/.rels', true)
  const workbook = links
    ? ([...relationships(links, '').values()].find((r) => r.type === 'officeDocument')?.path ??
      invalid())
    : 'xl/workbook.xml'
  let first = ''
  let date1904 = false
  scan(await read(workbook, true), 'workbook', {
    open(name, attrs, parent) {
      if (name === 'workbookPr') date1904 = attrs.date1904 === '1' || attrs.date1904 === 'true'
      if (!first && name === 'sheet' && parent === 'sheets') {
        const key = Object.keys(attrs).find((k) => k.endsWith(':id'))
        if (!key || !attrs[key]) invalid()
        first = attrs[key]
      }
    },
  })
  const path = workbook.replace(/[^/]+$/, '_rels/$&.rels')
  const rels = relationships((await read(path, true)) ?? invalid(), workbook)
  const sheet = rels.get(first)
  if (!sheet || sheet.type !== 'worksheet') invalid()
  const shared = [...rels.values()].find((r) => r.type === 'sharedStrings')
  const strings = shared ? sharedStrings(await read(shared.path)) : []
  const rows: unknown[][] = []
  let row: unknown[] | undefined
  let index = -1
  let type = ''
  let value = ''
  let data = 'before'
  scan(await read(sheet.path), 'worksheet', {
    open(name, attrs, parent) {
      if (name === 'sheetData' && parent === 'worksheet') {
        if (data !== 'before') invalid()
        data = 'inside'
      }
      if (data !== 'inside') return
      if (name === 'row' && parent === 'sheetData') {
        row = []
        index = -1
      } else if (name === 'c' && parent === 'row') {
        const next = attrs.r ? column(attrs.r) : index + 1
        if (next <= index || next >= 16384) invalid()
        index = next
        type = attrs.t ?? 'n'
        value = ''
      }
    },
    text(text, name, parent) {
      if (!row) return
      if ((name === 'v' && parent === 'c') || (name === 't' && (parent === 'is' || parent === 'r')))
        value += text
    },
    close(name) {
      if (name === 'sheetData') data = 'after'
      if (!row) return
      if (name === 'c') {
        const parsed = cell(type, value, strings, date1904)
        if (parsed !== undefined) row[index] = parsed
      } else if (name === 'row') {
        if (row.length) rows.push(row)
        row = undefined
      }
    },
  })
  if (data !== 'after') invalid()
  const table = sheetRows(rows)
  return finishSheet(table.rows, options, table.header)
}
