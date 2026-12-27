import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import type { ReportChart } from '../calculates/analysisResult'
import { reportLabel } from '../calculates/reportLabel'
import { isCurrent, type Entry } from '../records/archive'
import { sameRecipe, type Recipe, type Study } from '../records/recipe'
import { display, tableMarkdown, type Cell, type ResultTable, type TableStyle } from './table'

interface SourceItem {
  key: string
  source: Entry
  title: string
  note: string
  included: boolean
}
export type BookItem = SourceItem &
  (
    | { kind: 'table'; table: ResultTable }
    | { kind: 'chart'; chart: ReportChart }
    | { kind: 'original' }
  )
export interface BookSettings extends TableStyle {
  title: string
  note: string
  provenance: boolean
}
export const initialSettings: BookSettings = {
  title: '统计分析报告',
  note: '',
  digits: 3,
  stars: true,
  provenance: true,
}
export function bookItems(entries: Entry[]) {
  const result: BookItem[] = []
  for (const source of entries) {
    const base = { source, included: true, note: '' }
    if (source.tables?.length) {
      for (const table of source.tables)
        result.push({
          ...base,
          key: source.id + '/' + table.id,
          kind: 'table',
          title: table.title,
          table,
        })
    } else {
      result.push({
        ...base,
        key: source.id + '/original',
        kind: 'original',
        title: methods[source.method],
      })
    }
    if (source.chart)
      result.push({
        ...base,
        key: source.id + '/chart',
        kind: 'chart',
        title: source.chart.title,
        chart: source.chart,
      })
  }
  return result
}

export function moveItem(items: BookItem[], key: string, position: number) {
  const from = items.findIndex((item) => item.key === key)
  if (from < 0 || position < 0 || position >= items.length || position === from) return items
  return items.toSpliced(from, 1).toSpliced(position, 0, items[from])
}
function treatment(recipe: Recipe, group: 'settings' | 'score' | 'shape') {
  return {
    ...recipe,
    filter: '',
    seed: 0,
    steps: recipe.steps.filter((s) =>
      group === 'shape' ? s.kind === 'wide' || s.kind === 'long' : s.kind === group,
    ),
  }
}
function filterKey(r: Recipe) {
  const filters = [...r.steps.filter((step) => step.kind === 'wide' || step.kind === 'long'), r]
  return JSON.stringify(
    filters
      .filter((f) => f.filter)
      .map((f) => [f.filter, f.filter.includes('random') ? f.seed : 0]),
  )
}
export function checks(items: BookItem[], study: Study | null) {
  const active = items.filter((i) => i.included)
  const entries = Array.from(new Set(active.map((i) => i.source)))
  const first = entries[0]
  if (!first) return []
  const result: string[] = []
  const historical = entries.filter((e) => !isCurrent(e, study))
  if (historical.length) result.push('含 ' + historical.length + ' 条历史记录')
  if (entries.some((e) => e.app !== first.app)) result.push('软件版本不同')
  if (
    entries.some(
      (e) => e.study !== first.study || e.recipe.source.digest !== first.recipe.source.digest,
    )
  )
    result.push('数据来源不同')
  if (entries.some((e) => filterKey(e.recipe) !== filterKey(first.recipe)))
    result.push('筛选条件或种子不同')
  for (const [kind, message] of [
    ['settings', '缺失、插值或变量设置不同'],
    ['score', '计分规则不同'],
    ['shape', '宽长转换步骤不同'],
  ] as const) {
    const a = treatment(first.recipe, kind)
    if (entries.slice(1).some((e) => !sameRecipe(a, treatment(e.recipe, kind))))
      result.push(message)
  }
  if (entries.some((e) => e.inputRows !== first.inputRows || e.complete !== first.complete))
    result.push('筛选后行数或所选列完整数不同')
  if (
    entries.some((e) => !sameRecipe(e.recipe, first.recipe)) &&
    !result.some((t) => t.endsWith('不同'))
  )
    result.push('数据处理步骤不同')
  if (active.some((i) => i.kind === 'original')) result.push('整份报告沿用原显示精度和显著性标记')
  if (active.some((i) => i.kind === 'chart' && i.chart.series.some((s) => s.scatter)))
    result.push('散点图可能包含个体观测，分享前请确认范围')
  return result
}
export type Section = { item: BookItem; caption: string; notes: string[] }
export function sections(items: BookItem[], settings: BookSettings, study: Study | null) {
  const labels = { chart: '图', table: '表', original: '报告' }
  const counts = { chart: 0, table: 0, original: 0 }
  return items
    .filter((i) => i.included)
    .map((item): Section => {
      const source = item.source
      const notes: string[] = []
      const caption =
        labels[item.kind] +
        ' ' +
        ++counts[item.kind] +
        '　' +
        (item.title.trim() || methods[source.method])
      if (item.kind === 'table') {
        const t = item.table
        if (t.n != null) notes.push('N = ' + t.n + '。' + t.sample)
        else if (t.sample) notes.push(t.sample)
        if (t.counts?.length && !t.headers.includes('有效值数'))
          notes.push('按表中行序，有效数分别为 ' + t.counts.join('、') + '。')
        if (t.correction)
          notes.push(
            t.correction === '不校正'
              ? '未进行多重比较校正。'
              : '多重比较校正采用 ' + t.correction + ' 法。',
          )
        notes.push(...(t.notes ?? []))
        if (
          settings.stars &&
          t.rows.some((r) =>
            r.some(
              (c) =>
                typeof c === 'object' &&
                (c.kind === 'probability' || ('p' in c && c.p !== undefined)),
            ),
          )
        )
          notes.push('* p < .05，** p < .01，*** p < .001。')
      }
      if (settings.provenance) {
        const status = isCurrent(source, study) ? '' : '历史结果，'
        notes.push(
          status +
            methods[source.method] +
            '，筛选后 ' +
            source.inputRows +
            ' 行，PsychPen ' +
            source.app +
            '。',
        )
      }
      if (item.note.trim()) notes.push(item.note.trim())
      return { item, caption, notes }
    })
}
export function sectionMarkdown(section: Section, style: TableStyle, png?: string) {
  const { item, caption, notes } = section
  let body = ''
  if (item.kind === 'table') body = tableMarkdown(item.table, style)
  else if (item.kind === 'original')
    body = item.source.report.trim().replace(/^(#{1,4}) /gm, '##$1 ')
  else {
    if (!png) throw new Error('图表尚未生成')
    body = '![' + reportLabel(item.title) + '](' + png + ')'
  }
  return ['## ' + reportLabel(caption), body, ...notes.map((n) => '> ' + reportLabel(n))].join(
    '\n\n',
  )
}
export function bookMarkdown(
  content: Section[],
  settings: BookSettings,
  images: Map<string, string>,
) {
  return (
    [
      '# ' + reportLabel(settings.title.trim() || initialSettings.title),
      ...content.map((s) => sectionMarkdown(s, settings, images.get(s.item.key))),
      ...(settings.note.trim() ? [reportLabel(settings.note.trim())] : []),
    ].join('\n\n') + '\n'
  )
}

function safeCell(s: string) {
  const normalized = s.replace(/[\t\n\r]+/g, ' ')
  return /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(normalized) ? "'" + normalized : normalized
}
function raw(cell: Cell) {
  if (typeof cell !== 'object') return [String(cell)]
  if (cell.kind === 'interval') return [String(cell.lower), String(cell.upper)]
  if (cell.kind === 'coefficients') return cell.values.map(String)
  return [String(cell.value)]
}
export function sheetText(t: ResultTable, style: TableStyle, exact = false) {
  const widths = t.headers.map(() => 1)
  const names = t.headers.map((h) => [h])
  if (exact)
    for (const row of t.rows)
      row.forEach((cell, j) => {
        if (typeof cell !== 'object') return
        if (cell.kind === 'interval') {
          widths[j] = 2
          names[j] = ['下限', '上限'].map((s) => t.headers[j] + ' ' + s)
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
          const values = exact ? raw(cell) : [display(cell, style)]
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
