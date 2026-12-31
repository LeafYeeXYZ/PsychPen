import { tx } from '../locale'
import { reportParts } from '../reportMarkdown'
import type { Section } from './book'

export type Content = { caption: string; notes: string[] } & (
  | { kind: 'markdown'; markdown: string; repeats: number[] }
  | { kind: 'chart'; png: Uint8Array }
)
export type DocumentInput = Content[]
export type Grid = { kind: 'grid'; headers: string[]; rows: string[][]; repeat: number }
type Block =
  | Grid
  | { kind: 'image'; png: Uint8Array; caption: string }
  | { kind: 'heading' | 'detail' | 'note' | 'body'; text: string }

export function sectionData(section: Section, png?: Uint8Array): Content {
  const { caption, notes } = section
  if (section.kind === 'markdown') return section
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

function paragraphs(markdown: string, repeats: number[]): Block[] {
  let table = 0
  const blocks: Block[] = []
  for (const part of reportParts(markdown)) {
    if (part.kind === 'table') {
      blocks.push({
        kind: 'grid',
        headers: part.header.map(plain),
        rows: part.rows.map((row) => row.map(plain)),
        repeat: repeats[table++] ?? 1,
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
  for (const section of input) {
    const { caption, notes } = section
    if (section.kind === 'chart') blocks.push({ kind: 'image', png: section.png, caption })
    else {
      blocks.push({ kind: 'heading', text: caption })
      blocks.push(...paragraphs(section.markdown, section.repeats))
    }
    if (notes.length)
      blocks.push({ kind: 'note', text: tx('注　{0}', 'Note. {0}', notes.join(' ')) })
  }
  return blocks
}
