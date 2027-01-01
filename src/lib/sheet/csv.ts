import { tx } from '../locale'
import { cellText, columnNames, sheetRows } from './rows'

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

function* records(text: string) {
  text = text.replace(/^[\r\n]+/, '')
  const directive = /^sep=([^"])(?:\r\n?|\n)/i.exec(text)
  const separator = directive?.[1] ?? delimiter(text)
  let i = directive?.[0].length ?? 0
  let row: string[] = []
  while (i < text.length) {
    if (text[i] === '"') {
      const start = ++i
      for (;;) {
        i = text.indexOf('"', i)
        if (i < 0) throw new Error(tx('文本字段的引号未闭合', 'Unclosed quoted field'))
        if (text[i + 1] !== '"') break
        i += 2
      }
      row.push(text.slice(start, i).replaceAll('""', '"'))
      i++
      while (text[i] === ' ') i++
      if (i < text.length && text[i] !== separator && text[i] !== '\r' && text[i] !== '\n')
        throw new Error(tx('引号后缺少分隔符', 'Expected a delimiter after the closing quote'))
    } else {
      const start = i
      while (i < text.length && text[i] !== separator && text[i] !== '\n' && text[i] !== '\r') i++
      row.push(text.slice(start, i))
    }
    if (text[i] === separator) {
      i++
      continue
    }
    if (text[i] === '\r') i++
    if (text[i] === '\n') i++
    if (row.length > 1 || row[0] !== '') yield row
    row = []
  }
  if (row.length) yield row
}

export function parseText(file: ArrayBuffer) {
  const bytes = new Uint8Array(file)
  const encoding =
    bytes[0] === 255 && bytes[1] === 254
      ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255
        ? 'utf-16be'
        : 'utf-8'
  return sheetRows(records(new TextDecoder(encoding).decode(bytes)))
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
