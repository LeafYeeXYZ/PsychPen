import { tx } from '../locale'
import { createZip } from '../zip'
import { cellText, columnNames } from './rows'

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const pkg = 'http://schemas.openxmlformats.org/package/2006'
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'

function escapeText(text: string) {
  // Escape literal Excel escape sequences before encoding control characters.
  return text
    .toWellFormed()
    .replaceAll('&', '&amp;')
    .replace(/_(?=x[0-9A-Fa-f]{4}_)/g, '_x005F_')
    .replace(/[\p{Cc}\uFFFE\uFFFF]/gu, (c) =>
      c === '\n' || c === '\t'
        ? c
        : c === '\r'
          ? '&#13;'
          : '_x' + c.charCodeAt(0).toString(16).padStart(4, '0') + '_',
    )
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function columnName(index: number) {
  let result = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    result = String.fromCharCode(65 + ((n - 1) % 26)) + result
  return result
}

function cell(ref: string, value: unknown) {
  if (value == null) return ''
  if (typeof value === 'number' && Number.isFinite(value))
    return `<c r="${ref}"><v>${value}</v></c>`
  if (typeof value === 'boolean') return `<c r="${ref}" t="b"><v>${Number(value)}</v></c>`
  const text = cellText(value)
  if (text.length > 32767)
    throw new Error(
      tx(
        '单元格 {0} 的文字超过 Excel 的长度限制',
        'Text in cell {0} exceeds the Excel length limit',
        ref,
      ),
    )
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeText(text)}</t></is></c>`
}

function relationships(type: string, target: string) {
  return (
    xml +
    `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/${type}" Target="${target}"/></Relationships>`
  )
}

export function writeXlsx(rows: Record<string, unknown>[], filename: string) {
  const names = columnNames(rows)
  if (names.length > 16384 || rows.length >= 1048576)
    throw new Error(
      tx('数据超过 Excel 的行数或列数限制', 'Too many rows or columns for an Excel worksheet'),
    )
  const title =
    filename
      .replace(/[\\/?*[\]:\p{Cc}]/gu, '_')
      .slice(0, 31)
      .trim()
      .replace(/^'+|'+$/g, '') || 'PsychPen'
  const letters = names.map((_, i) => columnName(i))
  const parts = [xml, `<worksheet xmlns="${main}"><sheetData>`]
  for (let i = 0; i <= rows.length; i++) {
    const row = rows[i - 1]
    let line = `<row r="${i + 1}">`
    for (let j = 0; j < names.length; j++) {
      const key = names[j]
      if (i === 0 || Object.hasOwn(row, key))
        line += cell(letters[j] + (i + 1), i === 0 ? key : row[key])
    }
    parts.push(line + '</row>')
  }
  parts.push('</sheetData></worksheet>')
  return createZip({
    '[Content_Types].xml':
      xml +
      `<Types xmlns="${pkg}/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="${mime}sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${mime}worksheet+xml"/>
</Types>`,
    '_rels/.rels': relationships('officeDocument', 'xl/workbook.xml'),
    'xl/workbook.xml':
      xml +
      `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${escapeText(title)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': relationships('worksheet', 'worksheets/sheet1.xml'),
    'xl/worksheets/sheet1.xml': parts.join(''),
  })
}
