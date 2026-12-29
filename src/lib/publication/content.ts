import { tx } from '../locale'
import { reportParts } from '../reportMarkdown'
import type { Section } from './book'
import { display, type ResultTable, type TableStyle } from './table'

export type Content = { caption: string; notes: string[] } & (
  | { kind: 'table'; table: ResultTable }
  | { kind: 'original'; text: string }
  | { kind: 'chart'; png: Uint8Array }
)
export interface DocumentInput {
  title: string
  note: string
  style: TableStyle
  sections: Content[]
}
export type Grid = { kind: 'grid'; headers: string[]; rows: string[][]; repeat: number }
type Block =
  | Grid
  | { kind: 'image'; png: Uint8Array; caption: string }
  | { kind: 'heading' | 'detail' | 'note' | 'body'; text: string }

export function sectionData({ caption, notes, item }: Section, png?: Uint8Array): Content {
  if (item.kind === 'table') return { caption, notes, kind: item.kind, table: item.table }
  if (item.kind === 'original') return { caption, notes, kind: item.kind, text: item.source.report }
  if (!png?.length) throw new Error(tx('报告插图生成失败', 'Failed to create the report figure.'))
  return { caption, notes, kind: 'chart', png }
}

function plain(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(
      /&(?:gt|lt|amp|quot|#39);/g,
      (entity) =>
        ({ '&gt;': '>', '&lt;': '<', '&amp;': '&', '&quot;': '"', '&#39;': "'" })[entity] ?? entity,
    )
    .trim()
}

// Legacy reports contain only rendered text. Preserve the precision shown there.
function paragraphs(markdown: string): Block[] {
  const blocks: Block[] = []
  for (const part of reportParts(markdown)) {
    if (part.kind === 'table') {
      blocks.push({
        kind: 'grid',
        headers: part.header.map(plain),
        rows: part.rows.map((row) => row.map(plain)),
        repeat: 1,
      })
    } else {
      const text = plain(part.html)
      if (text)
        blocks.push({
          kind: part.kind === 'heading' || /^表\s*\d+/.test(text) ? 'detail' : 'body',
          text,
        })
    }
  }
  return blocks
}

export function wordBlocks(input: DocumentInput) {
  const blocks: Block[] = []
  for (const section of input.sections) {
    const { caption, notes } = section
    if (section.kind === 'chart') blocks.push({ kind: 'image', png: section.png, caption })
    else {
      blocks.push({ kind: 'heading', text: caption })
      if (section.kind === 'table') {
        const t = section.table
        const repeat = t.id === 'pairs' ? 2 : t.id === 'contrasts' ? 3 : 1
        blocks.push({
          kind: 'grid',
          headers: t.headers,
          rows: t.rows.map((r) => r.map((c) => display(c, input.style))),
          repeat,
        })
      } else blocks.push(...paragraphs(section.text))
    }
    if (notes.length)
      blocks.push({ kind: 'note', text: tx('注　{0}', 'Note. {0}', notes.join(' ')) })
  }
  if (input.note.trim()) blocks.push({ kind: 'body', text: input.note.trim() })
  return blocks
}
