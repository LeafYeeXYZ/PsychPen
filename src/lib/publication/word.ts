import { createZip } from 'psychpen/zip'

import { headerParts } from '../calculates/reportLabel'
import { tx } from '../locale'
import { wordBlocks, type Grid, type DocumentInput } from './content'

const w = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const packageRel = 'http://schemas.openxmlformats.org/package/2006/relationships'
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006'
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'

function escapeXml(text: string) {
  return text
    .toWellFormed()
    .replace(/[\p{Cc}\uFFFE\uFFFF]/gu, ' ')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
function textRun(s: string, italic = false) {
  return (
    '<w:r>' +
    (italic ? '<w:rPr><w:i/></w:rPr>' : '') +
    s
      .split(/\r\n?|\n/)
      .map((line) => '<w:t xml:space="preserve">' + escapeXml(line) + '</w:t>')
      .join('<w:br/>') +
    '</w:r>'
  )
}
function paragraph(text: string, style = 'Normal', properties = '') {
  const runs =
    style === 'HeaderCell'
      ? headerParts(text)
          .map((part, i) => (part ? textRun(part, i % 2 === 1) : ''))
          .join('')
      : textRun(text)
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/>${properties}</w:pPr>${runs}</w:p>`
}
const font =
  '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体" w:cs="Times New Roman"/>'
function paragraphStyle(
  id: string,
  name: string,
  size: number,
  before: number,
  after: number,
  bold = false,
  level?: number,
) {
  const base = id === 'Normal'
  return `<w:style w:type="paragraph" w:styleId="${id}"${base ? ' w:default="1"' : ''}>
  <w:name w:val="${name}"/>${base ? '' : '<w:basedOn w:val="Normal"/>'}<w:next w:val="Normal"/><w:qFormat/>
  <w:pPr>${bold ? '<w:keepNext/><w:keepLines/>' : ''}<w:spacing w:before="${before}" w:after="${after}" w:line="264" w:lineRule="auto"/>${level !== undefined ? '<w:outlineLvl w:val="' + level + '"/>' : ''}</w:pPr>
  <w:rPr>${font}${bold ? '<w:b/>' : ''}<w:color w:val="000000"/><w:sz w:val="${size}"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:style>`
}
const styles =
  xml +
  `<w:styles xmlns:w="${w}">` +
  [
    paragraphStyle('Normal', 'Normal', 24, 0, 120),
    paragraphStyle('Title', 'Title', 36, 0, 120, true),
    paragraphStyle('Heading1', 'heading 1', 30, 240, 120, true, 0),
    paragraphStyle('Heading2', 'heading 2', 25, 140, 90, true, 1),
    paragraphStyle('HeaderCell', 'Table heading', 21, 30, 30, true),
    paragraphStyle('DataCell', 'Table value', 21, 30, 30),
    paragraphStyle('Note', 'Table note', 21, 100, 100),
    paragraphStyle('Caption', 'Caption', 23, 80, 80),
  ].join('') +
  '</w:styles>'

const numeric = /^(?:[<>≤≥+-]|−)?[\d.][\d.eE+-]*[%*]*$|^\[.*\]$/
function units(text: string) {
  let size = 0
  for (const c of text) size += /[ -~]/.test(c) ? 1 : 2
  return size
}
function targetWidth(values: string[], isKey: boolean) {
  let length = 0
  for (const v of values) for (const line of v.split('\n')) length = Math.max(length, units(line))
  return Math.max(isKey ? 1300 : 740, Math.min(isKey ? 2760 : 2200, 200 + 106 * length))
}
/**
 * Split wide tables into column groups and repeat the identifying columns in each group.
 * 宽表按列分段，每段重复显示标识列。
 */
export function splitGrid(grid: Grid, width: number) {
  const { headers, rows } = grid
  const repeat = Math.min(grid.repeat, headers.length - 1)
  const columns = headers.map((h, i) => {
    const body = rows.map((r) => r[i] ?? '')
    const measure = body.filter((s) => s && s !== '—' && s !== '-' && s !== '(无)')
    const right = measure.length > 0 && measure.every((s) => numeric.test(s))
    return { i, right, goal: targetWidth([h, ...body], i < repeat) }
  })
  const base = columns.slice(0, repeat)
  const pieces: (typeof columns)[] = []
  let part = [...base]
  const widthOf = (cols: typeof columns) => cols.reduce((a, c) => a + c.goal, 0)
  for (const c of columns.slice(repeat)) {
    if (part.length > base.length && widthOf(part) + c.goal > width * 1.04) {
      pieces.push(part)
      part = [...base]
    }
    part.push(c)
  }
  if (part.length > base.length) pieces.push(part)
  return pieces.map((piece) => {
    const total = widthOf(piece)
    let used = 0
    return piece.map((column, k) => {
      const size = k === piece.length - 1 ? width - used : Math.floor((column.goal * width) / total)
      used += size
      return { ...column, size }
    })
  })
}
function wordGrid(grid: Grid, width: number, limit: number, hasNote: boolean) {
  const pieces = splitGrid(grid, width)
  let chars = 0
  const blocks: string[] = []
  for (const [part, columns] of pieces.entries()) {
    if (part)
      blocks.push(
        paragraph(
          tx('续表　{0} / {1}', 'Table continued · {0} / {1}', part + 1, pieces.length),
          'Heading2',
        ),
      )
    const sizes = columns.map((c) => `<w:gridCol w:w="${c.size}"/>`).join('')
    const row = (cells: string[], index: number) => {
      const head = index < 0
      const repeat = head ? '<w:tblHeader/>' : ''
      const border = head
        ? '<w:tcBorders><w:bottom w:val="single" w:sz="5" w:color="444444"/></w:tcBorders>'
        : ''
      const content = columns
        .map(({ i, size, right }) => {
          const props =
            ((
              index === grid.rows.length - 1
                ? hasNote && part === pieces.length - 1
                : grid.rows.length <= 6 || index === 0
            )
              ? '<w:keepNext/>'
              : '') +
            '<w:jc w:val="' +
            (right ? 'right' : 'left') +
            '"/>'
          return `<w:tc><w:tcPr><w:tcW w:w="${size}" w:type="dxa"/>${border}<w:vAlign w:val="center"/></w:tcPr>${paragraph(cells[i] ?? '', head ? 'HeaderCell' : 'DataCell', props)}</w:tc>`
        })
        .join('')
      chars += content.length
      if (chars > limit)
        throw new Error(
          tx(
            'Word 文件过大，请减少表格或分批导出',
            'Word document too large. Reduce the number of tables or export in batches.',
          ),
        )
      return `<w:tr><w:trPr><w:cantSplit/>${repeat}</w:trPr>${content}</w:tr>`
    }
    const body = grid.rows.map(row).join('')
    blocks.push(`<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>
    <w:tblBorders><w:top w:val="single" w:sz="10" w:color="000000"/><w:bottom w:val="single" w:sz="10" w:color="000000"/></w:tblBorders>
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="44" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="44" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>
    </w:tblPr><w:tblGrid>${sizes}</w:tblGrid>${row(grid.headers, -1)}${body}</w:tbl>`)
  }
  return blocks.join('')
}

function inlineFigure(caption: string, id: number, png: Uint8Array, wide: boolean) {
  // The capture uses 300 dpi. Scale down to the printable area without changing aspect ratio.
  const header = new DataView(png.buffer, png.byteOffset, png.byteLength)
  const width = (png.length >= 24 && header.getUint32(16)) || 1950
  const height = (png.length >= 24 && header.getUint32(20)) || 1097
  const emu = Math.min(
    914400 / 300,
    ((wide ? 9 : 6.5) * 914400) / width,
    ((wide ? 5.7 : 8.2) * 914400) / height,
  )
  const cx = Math.round(width * emu),
    cy = Math.round(height * emu)
  const name = escapeXml(caption)
  return (
    `<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">
    <wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}" descr="${name}"/>
    <a:graphic><a:graphicData uri="${drawing}/picture"><pic:pic>
    <pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr>
    <pic:blipFill><a:blip r:embed="image${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
    <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
    </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>` +
    paragraph(caption, 'Caption', '<w:jc w:val="center"/>')
  )
}
function relationships(body: string) {
  return xml + `<Relationships xmlns="${packageRel}">${body}</Relationships>`
}
export function createWord(input: DocumentInput) {
  const blocks = wordBlocks(input)
  if (!blocks.length) throw new Error(tx('请先加入统计结果或图表', 'Add a result or figure first.'))
  const wide = blocks.some((b) => b.kind === 'grid' && b.headers.length > 8)
  const page = wide
    ? '<w:pgSz w:w="15840" w:h="12240" w:orient="landscape"/>'
    : '<w:pgSz w:w="12240" w:h="15840"/>'
  const files: Record<string, string | Uint8Array> = {}
  let links = `<Relationship Id="styles" Type="${rel}/styles" Target="styles.xml"/>`
  let count = 0,
    remaining = 48 * 1024 * 1024
  const parts = [paragraph(tx('统计报告', 'Statistical report'), 'Title')]
  for (const [position, b] of blocks.entries()) {
    let text: string
    if (b.kind === 'image') {
      const num = ++count
      const path = `media/plot${num}.png`
      files['word/' + path] = b.png
      links += `<Relationship Id="image${num}" Type="${rel}/image" Target="${path}"/>`
      text = inlineFigure(b.caption, num, b.png, wide)
      remaining -= b.png.length
    } else if (b.kind === 'grid')
      text = wordGrid(b, wide ? 12960 : 9360, remaining, blocks[position + 1]?.kind === 'note')
    else
      text = paragraph(
        b.text,
        { body: 'Normal', note: 'Note', detail: 'Heading2', heading: 'Heading1' }[b.kind],
      )
    remaining -= text.length
    if (remaining < 0)
      throw new Error(
        tx(
          'Word 文件过大，请减少表格或分批导出',
          'Word document too large. Reduce the number of tables or export in batches.',
        ),
      )
    parts.push(text)
  }
  const body =
    xml +
    `<w:document xmlns:w="${w}" xmlns:r="${rel}" xmlns:wp="${drawing}/wordprocessingDrawing" xmlns:a="${drawing}/main" xmlns:pic="${drawing}/picture">
  <w:body>${parts.join('')}<w:sectPr>${page}<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`
  files['[Content_Types].xml'] =
    xml +
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`
  files['_rels/.rels'] = relationships(
    `<Relationship Id="root" Type="${rel}/officeDocument" Target="word/document.xml"/>`,
  )
  files['word/document.xml'] = body
  files['word/styles.xml'] = styles
  files['word/_rels/document.xml.rels'] = relationships(links)
  return createZip(files)
}
