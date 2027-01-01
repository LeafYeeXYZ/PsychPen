import { tx } from '../locale'
import { cellText, columnNames, createSheetRows } from './rows'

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
async function* chunks(file: Blob | ArrayBuffer) {
  const size = file instanceof Blob ? file.size : file.byteLength
  let decoder: TextDecoder | undefined
  for (let start = 0; start < size; start += chunkSize) {
    const end = Math.min(size, start + chunkSize)
    const bytes =
      file instanceof Blob
        ? new Uint8Array(await file.slice(start, end).arrayBuffer())
        : new Uint8Array(file, start, end - start)
    decoder ??= new TextDecoder(
      bytes[0] === 255 && bytes[1] === 254
        ? 'utf-16le'
        : bytes[0] === 254 && bytes[1] === 255
          ? 'utf-16be'
          : 'utf-8',
    )
    yield decoder.decode(bytes, { stream: end < size })
  }
}

export async function parseText(file: Blob | ArrayBuffer) {
  const { append, rows } = createSheetRows()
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
  return rows
}

function field(value: unknown) {
  const text = cellText(value)
  return /[",;\t\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

export function writeCsv(rows: Record<string, unknown>[]) {
  const names = columnNames(rows)
  const lines = [names.map(field).join(',')]
  for (const row of rows)
    lines.push(names.map((name) => (Object.hasOwn(row, name) ? field(row[name]) : '')).join(','))
  return new TextEncoder().encode('\uFEFF' + lines.join('\r\n'))
}
