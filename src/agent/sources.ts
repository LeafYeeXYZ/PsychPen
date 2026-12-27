import { Lexer } from 'marked'

import type { Message } from './completion'

export interface ReportLink {
  id: string
  label: string
  report: string
  revision: number
  table?: number
  row?: number
}

// 只缓存行数。引用以本轮完整工具回执为准，不解析模型写出的表格或统计量。
const lengths = new WeakMap<Message, number[]>()
function rowCounts(message: Message, report: string) {
  const previous = lengths.get(message)
  if (previous) return previous
  const counts = Lexer.lex(report).flatMap((t) =>
    t.type === 'table' && Array.isArray(t.rows) ? [t.rows.length] : [],
  )
  lengths.set(message, counts)
  return counts
}

export function reportLinks(messages: Message[], index: number) {
  const links: ReportLink[] = []
  const result = { links, missing: false, numeric: false }
  const answer = messages[index]
  if (answer?.role !== 'assistant' || typeof answer.content !== 'string') return result
  const reports = new Map<number, Message>()
  for (let pos = index - 1; pos >= 0; pos--) {
    const m = messages[pos]
    if (m.role === 'user') break
    const d = m.display
    if (
      m.role === 'tool' &&
      d?.kind === 'report' &&
      d.reportNumber &&
      !d.detached &&
      m.excerpt === undefined &&
      d.analysis?.report &&
      d.analysis.report === m.content
    )
      reports.set(d.reportNumber, m)
  }
  const seen = new Set<string>()
  const pattern = /【R[^】\n]{0,60}】/g
  result.numeric = /\d/.test(answer.content.replace(pattern, ''))
  for (const [token] of answer.content.matchAll(pattern)) {
    if (seen.has(token)) continue
    if (seen.size >= 24) {
      result.missing = true
      break
    }
    seen.add(token)
    const parts = /^【R([1-9]\d{0,2})(?:\.([1-9]\d{0,4})\.([1-9]\d{0,6}))?】$/.exec(token)
    const m = parts && reports.get(Number(parts[1]))
    const analysis = m?.display?.analysis
    if (!m || !analysis || m.display?.revision == null) {
      result.missing = true
      continue
    }
    const link: ReportLink = {
      label: analysis.method,
      id: token.slice(1, -1),
      report: analysis.report,
      revision: m.display.revision,
    }
    if (parts[2]) {
      const table = Number(parts[2]),
        row = Number(parts[3])
      if (row > (rowCounts(m, analysis.report)[table - 1] ?? 0)) {
        result.missing = true
        continue
      }
      link.table = table
      link.row = row
    }
    links.push(link)
  }
  return result
}
