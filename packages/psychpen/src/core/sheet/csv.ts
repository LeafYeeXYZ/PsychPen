import { tx } from '../../locale.ts'
import { Decoder, Encoder } from './encoding.ts'
import { finishSheet } from './prepare.ts'
import { cellText, columnNames, createSheetRows } from './rows.ts'
import type { SheetBytes, SheetFile } from './source.ts'
import type { ReadOptions, Sheet } from './types.ts'

function delimiter(text: string) {
  const counts = new Map([
    [',', 0],
    ['\t', 0],
    [';', 0],
  ])
  let quoted = false
  for (const c of text) {
    if (c === '"') quoted = !quoted
    if (quoted) continue
    if (c === '\n' || c === '\r') break
    const count = counts.get(c)
    if (count !== undefined) counts.set(c, count + 1)
  }
  let best = ','
  let max = 0
  for (const [key, count] of counts) {
    if (count > max) {
      best = key
      max = count
    }
  }
  return best
}

// Blob streams can deliver an entire file in one chunk. Bound both the read
// and the decoded text while letting the decoder carry split characters.
const chunkSize = 256 * 1024
async function* chunks(file: SheetFile | SheetBytes) {
  const size = 'size' in file ? file.size : file.byteLength
  let decoder: Decoder | undefined
  for (let start = 0; start < size; start += chunkSize) {
    const end = Math.min(size, start + chunkSize)
    const bytes =
      'size' in file
        ? new Uint8Array(await file.slice(start, end).arrayBuffer())
        : ArrayBuffer.isView(file)
          ? file.subarray(start, end)
          : new Uint8Array(file, start, end - start)
    decoder ??= new Decoder(
      bytes[0] === 255 && bytes[1] === 254
        ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255
          ? 'utf-16be'
          : 'utf-8',
    )
    yield decoder.decode(bytes, { stream: end < size })
  }
}

/**
 * Read CSV or delimited text in chunks. The first record names the columns. Numeric text is converted by default, except for integer IDs with leading zeros and very large values.
 *
 * 分块读取 CSV 或分隔文本。首条记录为列名，默认转换数值文本，带前导零的整数编号和超大数值保留为文本。
 *
 * @typeParam Raw - Whether to keep decoded values.
 *
 * 是否保留解码原值。
 * @param file - UTF-8 or BOM-marked UTF-16 bytes or file. Commas, tabs, semicolons and a leading `sep=` directive are recognized.
 *
 * UTF-8 或带 BOM 的 UTF-16 字节数据或文件。自动识别逗号、制表符、分号和开头的 `sep=` 指令。
 * @param options - By default, apply {@link prepareRows}. Set raw to true to skip conversion.
 *
 * 默认应用 {@link prepareRows}，将 raw 设为 true 可跳过转换。
 * @throws If a quoted field is incomplete or has an invalid delimiter. By default, empty tables and blank or duplicate names after trimming also cause an error.
 *
 * 引号未闭合或闭引号后分隔符无效时抛出错误。默认模式下，表中无数据行或列，或列名去除两端空白后为空或重复时也会报错。
 */
export async function readCsv<Raw extends boolean = false>(
  file: SheetFile | SheetBytes,
  options?: ReadOptions<Raw>,
): Promise<Sheet<Raw>> {
  const { append, table } = createSheetRows()
  let prefix = ''
  let separator = ''
  let quoted = false
  const row: string[] = []
  let cell = ''
  let state: 'plain' | 'quoted' | 'closed' | 'padding' = 'plain'

  function read(text: string, last = false) {
    if (!separator) {
      // The first logical record determines the delimiter and may itself span chunks.
      if (!prefix) text = text.replace(/^[\r\n]+/, '')
      let i = 0
      for (; i < text.length; i++) {
        if (text[i] === '"') quoted = !quoted
        if (!quoted && (text[i] === '\r' || text[i] === '\n')) break
      }
      if (!last && i === text.length) {
        prefix += text
        return
      }
      text = prefix + text
      prefix = ''
      const directive = /^sep=([^"])(?:\r\n?|\n)/i.exec(text)
      separator = directive?.[1] ?? delimiter(text)
      if (directive) text = text.slice(directive[0].length)
    }
    for (let i = 0; i < text.length;) {
      if (state === 'quoted') {
        const end = text.indexOf('"', i)
        if (end < 0) {
          cell += text.slice(i)
          break
        }
        cell += text.slice(i, end)
        state = 'closed'
        i = end + 1
        continue
      }
      const c = text[i++]
      if (c === separator || c === '\r' || c === '\n') {
        row.push(cell)
        cell = ''
        state = 'plain'
        if (c === separator) continue
        if (row.length > 1 || row[0] !== '') append(row)
        row.length = 0
        if (c === '\r' && text[i] === '\n') i++
      } else if (c === '"' && state === 'closed') {
        cell += '"'
        state = 'quoted'
      } else if (state !== 'plain') {
        if (c !== ' ')
          throw new Error(tx('引号后缺少分隔符', 'Expected a delimiter after the closing quote'))
        state = 'padding'
      } else if (c === '"' && !cell) {
        state = 'quoted'
      } else {
        const start = i - 1
        while (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') i++
        cell += text.slice(start, i)
      }
    }
    if (last && state === 'quoted')
      throw new Error(tx('文本字段的引号未闭合', 'Unclosed quoted field'))
  }
  for await (const text of chunks(file)) read(text)
  read('\n', true)
  const { rows, header } = table()
  return finishSheet(rows, options, header)
}

function field(value: unknown) {
  const text = cellText(value)
  return /[",;\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

/**
 * Encode a comma-separated table as UTF-8 with a BOM and CRLF line endings.
 *
 * 将逗号分隔的表格编码为带 BOM 的 UTF-8 字节，使用 CRLF 换行。
 *
 * @param rows - Records in output order. Columns follow first appearance and null or absent values produce empty cells.
 *
 * 按输出顺序排列的记录。列按首次出现的顺序排列，null 和缺失的键输出为空单元格。
 */
export function writeCsv(rows: readonly Record<string, unknown>[]) {
  const names = columnNames(rows)
  const lines = [names.map(field).join(',')]
  for (const row of rows)
    lines.push(names.map((name) => (Object.hasOwn(row, name) ? field(row[name]) : '')).join(','))
  return new Encoder().encode('\uFEFF' + lines.join('\r\n'))
}
