import { renderToHtml } from '@pierre/words'

const decode = new TextDecoder()
// Only formatting tags can come from the source. Words generates all tables and math SVGs.
const allowedHtml = {
  br: [],
  i: [],
  b: [],
  em: [],
  strong: [],
  sub: [],
  sup: [],
  s: [],
  del: [],
  u: [],
  span: [],
}

/**
 * Sanitize the returned HTML before inserting it into the DOM.
 * 将返回的 HTML 插入 DOM 前须先过滤不安全的内容。
 */
export function reportHTML(markdown: string) {
  return decode
    .decode(renderToHtml(markdown, { cjk: true, math: true, allowedHtml }))
    .replace(/<svg\b([^>]*) style="display:block;[^"]*"/g, '<svg$1 class="math-block"')
}

type ReportTable = { kind: 'table'; header: string[]; rows: string[][] }
type ReportPart = ReportTable | { kind: 'heading' | 'text'; html: string }

/**
 * Split a report into headings, text and tables without a DOM.
 * 在无 DOM 环境中也可将报告拆分为标题、正文和表格。
 */
export function reportParts(markdown: string) {
  // The accessible label preserves TeX structure that would be lost by flattening SVG glyphs.
  const html = reportHTML(markdown).replace(
    /<svg\b[^>]* aria-label="([^"]*)"[^>]*>[\s\S]*?<\/svg>/g,
    (svg, tex: string) =>
      svg.includes('class="math-block"') ? `<p>$$${tex.trim()}$$</p>` : `$${tex}$`,
  )
  const parts: ReportPart[] = []
  let table: ReportTable | undefined
  let row: string[] = []
  let start = 0
  const boundaries = /<(\/?)(table|tr|th|td|h[1-6]|p|li|ul|ol|pre|blockquote|hr)\b[^>]*>/g
  for (const match of html.matchAll(boundaries)) {
    const [, closing, tag] = match
    // A display formula inside a cell belongs to that cell, not a separate paragraph.
    if (table && tag === 'p') continue
    const content = html.slice(start, match.index).trim()
    start = match.index + match[0].length
    if (table) {
      if (!closing) continue
      if (tag === 'th') table.header.push(content)
      else if (tag === 'td') row.push(content)
      else if (tag === 'tr' && row.length) {
        table.rows.push(row)
        row = []
      } else if (tag === 'table') {
        parts.push(table)
        table = undefined
      }
    } else {
      if (content)
        parts.push({ kind: closing && /^h[1-6]$/.test(tag) ? 'heading' : 'text', html: content })
      if (tag === 'table' && !closing) table = { kind: 'table', header: [], rows: [] }
    }
  }
  return parts
}

export function reportTables(markdown: string) {
  return reportParts(markdown).filter((part) => part.kind === 'table')
}
