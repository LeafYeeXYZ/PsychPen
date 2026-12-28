import { Lexer, type Token, type Tokens } from 'marked'

import { tx } from '../locale'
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
  return { caption, notes, kind: item.kind, png }
}

function plain(s: string) {
  return s
    .replace(/(?<!\\)<br\s*\/?>/gi, '\n')
    .replace(/(?<!\\)<\/?(?:sub|sup|strong|i|b|em)>/gi, '')
    .replace(/\\([\\|`*[\]<>~$&_])/g, '$1')
    .replace(
      /&(?:gt|lt|amp|quot|#39);/g,
      (entity) =>
        ({ '&gt;': '>', '&lt;': '<', '&amp;': '&', '&quot;': '"', '&#39;': "'" })[entity] ?? entity,
    )
    .trim()
}
function isTable(token: Token): token is Tokens.Table {
  return token.type === 'table' && Array.isArray(token.header) && Array.isArray(token.rows)
}
function isList(token: Token): token is Tokens.List {
  return token.type === 'list' && Array.isArray(token.items)
}
/** 旧记录以显示文本转写，不从 Markdown 推断统计量。 */
function paragraphs(tokens: Token[]): Block[] {
  const blocks: Block[] = []
  for (const token of tokens) {
    if (token.type === 'space' || token.type === 'hr' || token.type === 'def') continue
    if (isTable(token)) {
      const t = token
      blocks.push({
        kind: 'grid',
        headers: t.header.map((c) => plain(c.text)),
        rows: t.rows.map((row) => row.map((c) => plain(c.text))),
        repeat: 1,
      })
    } else if (isList(token)) {
      for (const item of token.items) blocks.push(...paragraphs(item.tokens))
    } else if (token.type === 'blockquote') {
      blocks.push(...paragraphs(token.tokens ?? []))
    } else {
      const text = plain('text' in token && typeof token.text === 'string' ? token.text : token.raw)
      if (text)
        blocks.push({
          kind: token.type === 'heading' || /^表\s*\d+/.test(text) ? 'detail' : 'body',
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
      } else blocks.push(...paragraphs(Lexer.lex(section.text)))
    }
    if (notes.length)
      blocks.push({ kind: 'note', text: tx('注　{0}', 'Note. {0}', notes.join(' ')) })
  }
  if (input.note.trim()) blocks.push({ kind: 'body', text: input.note.trim() })
  return blocks
}
