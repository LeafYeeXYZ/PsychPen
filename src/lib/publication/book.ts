import { reportLabel } from '../calculates/reportLabel'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../catalog'
import { tx } from '../locale'
import { menuName } from '../menu'
import type { Figure } from '../plots/paper'
import type { Entry, ReportItem, SavedCalculation } from '../records/report'
import { coefficientChart, type PublicationChart } from './linked'
import { display, type Cell, type ResultTable } from './table'

export type Section = { key: string; sourceId: string; caption: string; notes: string[] } & (
  | { kind: 'markdown'; markdown: string; repeats: number[] }
  | { kind: 'chart'; chart: PublicationChart }
  | { kind: 'plot'; figure: Figure }
)

function resultSection(entry: Entry | SavedCalculation): Section {
  const report = entry.report.trim()
  const heading = /^#{1,2} (.+)/.exec(report)
  const caption = heading
    ? heading[1].replace(/\\([\\|`*[\]<>~$&_])/g, '$1')
    : 'method' in entry
      ? menuName(methods[entry.method])
      : entry.title
  const notes = new Set<string>()
  const tables = entry.tables ?? []
  const sharedN = 'method' in entry && tables.every((t) => t.n === tables[0].n)
  const repeats: number[] = []
  for (const t of tables) {
    repeats.push(t.repeat ?? (t.id === 'pairs' ? 2 : t.id === 'contrasts' ? 3 : 1))
    if (sharedN && t.n != null) notes.add(tx('N = {0}。{1}', 'N = {0}. {1}', t.n, t.sample))
    else if (t.sample) notes.add(t.sample)
    if (t.counts?.length && !t.headers.some((h) => h === '有效值数' || h === 'Valid n'))
      notes.add(
        tx(
          '按表中行序，有效数分别为 {0}。',
          'Valid counts in row order: {0}.',
          t.counts.join(tx('、', ', ')),
        ),
      )
    if (t.correction)
      notes.add(
        t.correction === '不校正' || t.correction === 'Unadjusted'
          ? tx('未进行多重比较校正。', 'Unadjusted p values.')
          : t.id === 'contrasts'
            ? t.correction
            : tx('多重比较校正采用 {0} 法。', 'Multiple-comparison adjustment: {0}.', t.correction),
      )
    for (const note of t.notes ?? []) notes.add(note)
  }
  if (!report.includes('*** p < .001') && (report.includes('*</sup>') || report.includes('*</i>')))
    notes.add(tx('* p < .05，** p < .01，*** p < .001。', '* p < .05, ** p < .01, *** p < .001.'))
  const body = report
    .slice(heading?.[0].length ?? 0)
    .trim()
    .replace(/^## /gm, '### ')
  return {
    key: entry.id,
    sourceId: entry.id,
    kind: 'markdown',
    caption,
    markdown: body,
    repeats,
    notes: [...notes].filter((n) => n && !report.includes(n)),
  }
}

export function sections(items: ReportItem[]): Section[] {
  const result: Section[] = []
  let count = 0
  const caption = (title: string) => tx('图 {0}　{1}', 'Figure {0} · {1}', ++count, title)
  for (const item of items) {
    const sourceId = item.id
    if ('figure' in item) {
      result.push({
        key: sourceId,
        sourceId,
        kind: 'plot',
        figure: item.figure,
        caption: caption(item.title),
        notes: [],
      })
      continue
    }
    result.push(resultSection(item))
    for (const [suffix, chart] of [
      ['/chart', item.chart],
      ['/companion', item.chart?.companion],
      ['/coefficients', coefficientChart(item.tables)],
    ] as const) {
      if (!chart) continue
      result.push({
        key: sourceId + suffix,
        sourceId,
        kind: 'chart',
        chart,
        caption: caption(chart.title),
        notes: [],
      })
    }
  }
  return result
}

export function reportTitle() {
  return tx('统计报告', 'Statistical report')
}

export function bookMarkdown(
  content: Section[],
  images: Map<string, string>,
  singleReport?: string,
) {
  if (singleReport !== undefined && !images.size) return singleReport
  const parts = [singleReport?.trimEnd() ?? '# ' + reportTitle()]
  for (const section of content) {
    if (singleReport !== undefined && section.kind === 'markdown') continue
    const caption = reportLabel(section.caption)
    parts.push('## ' + caption)
    if (section.kind === 'markdown') parts.push(section.markdown)
    else {
      const png = images.get(section.key)
      if (!png) throw new Error(tx('图表尚未生成', 'The chart is not ready.'))
      parts.push('![' + caption + '](' + png + ')')
    }
    for (const note of section.notes) parts.push('> ' + reportLabel(note))
  }
  return parts.join('\n\n') + '\n'
}

function safeCell(s: string) {
  const normalized = s.replace(/[\t\n\r]+/g, ' ')
  return /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(normalized) ? "'" + normalized : normalized
}
function raw(cell: Cell) {
  if (typeof cell !== 'object') return [String(cell)]
  if (cell.kind === 'interval') return [String(cell.lower), String(cell.upper)]
  if (cell.kind === 'compound') return cell.values.map((v) => String(v ?? ''))
  if (cell.kind === 'coefficients') return cell.values.map(String)
  return [String(cell.value)]
}
export function sheetText(t: ResultTable, exact = false) {
  const widths = t.headers.map(() => 1)
  const names = t.headers.map((h) => [h])
  if (exact)
    for (const row of t.rows)
      row.forEach((cell, j) => {
        if (typeof cell !== 'object') return
        if (cell.kind === 'interval') {
          widths[j] = 2
          names[j] = [tx('下限', 'Lower'), tx('上限', 'Upper')].map((s) => t.headers[j] + ' ' + s)
        }
        if (cell.kind === 'compound' && cell.values.length >= widths[j]) {
          widths[j] = cell.values.length
          names[j] = cell.headers.map((name) => t.headers[j] + ' ' + name)
        }
        if (cell.kind === 'coefficients' && cell.values.length >= widths[j]) {
          widths[j] = cell.values.length
          names[j] = cell.values.map((_, i) => 'b' + i)
        }
      })
  return [
    names.flat().map(safeCell).join('\t'),
    ...t.rows.map((row) =>
      row
        .flatMap((cell, j) => {
          const values = exact ? raw(cell) : [display(cell)]
          const output = values.map((v) =>
            typeof cell === 'string' ? safeCell(v) : v.replace(/[\r\n\t]+/g, ' '),
          )
          while (output.length < widths[j]) output.push('')
          return output
        })
        .join('\t'),
    ),
  ].join('\n')
}
