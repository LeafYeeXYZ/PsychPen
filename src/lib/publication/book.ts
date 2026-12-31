import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../hooks/useNav'
import type { SavedPlot } from '../../hooks/usePlotDrafts'
import { reportLabel } from '../calculates/reportLabel'
import { tx } from '../locale'
import { menuName } from '../menu'
import { isCurrent, matrixInfo, momentInput, type Entry } from '../records/archive'
import { sameRecipe, type Recipe, type Study } from '../records/recipe'
import { coefficientChart, type PublicationChart } from './linked'
import { display, tableMarkdown, type Cell, type ResultTable, type TableStyle } from './table'

interface SourceItem {
  key: string
  title: string
  note: string
  included: boolean
}
export type BookItem = SourceItem &
  (
    | { kind: 'table'; table: ResultTable; source: Entry }
    | { kind: 'chart'; chart: PublicationChart; source: Entry }
    | { kind: 'original'; source: Entry }
    | ({ kind: 'plot' } & SavedPlot)
  )
export interface BookSettings extends TableStyle {
  title: string
  note: string
  provenance: boolean
}
export const initialSettings: BookSettings = {
  get title() {
    return tx('统计分析报告', 'Statistical report')
  },
  note: '',
  digits: 3,
  stars: true,
  provenance: true,
}
export function bookItemName(item: BookItem) {
  return menuName(item.kind === 'plot' ? item.source.page : methods[item.source.method])
}
export function bookItems(entries: Entry[], plots: SavedPlot[] = []) {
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
        title: menuName(methods[source.method]),
      })
    }
    const chart = coefficientChart(source.tables)
    if (chart)
      result.push({
        ...base,
        included: false,
        key: source.id + '/coefficients',
        kind: 'chart',
        title: chart.title,
        chart,
      })
    if (source.chart)
      result.push({
        ...base,
        key: source.id + '/chart',
        kind: 'chart',
        title: source.chart.title,
        chart: source.chart,
      })
  }
  for (const plot of plots) result.push({ ...plot, kind: 'plot', included: true, note: '' })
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
function sourceKey(entry: BookItem['source']) {
  return matrixInfo(entry)?.key ?? JSON.stringify([entry.study, entry.recipe.source.digest])
}

function sheetChecks(entries: BookItem['source'][]) {
  if (entries.length < 2) return []
  const first = entries[0]
  const result: string[] = []
  if (entries.some((e) => filterKey(e.recipe) !== filterKey(first.recipe)))
    result.push(tx('筛选条件或种子不同', 'Filters or seeds differ'))
  for (const [kind, message] of [
    [
      'settings',
      tx('缺失、插值或变量设置不同', 'Missing data, imputation or variable settings differ'),
    ],
    ['score', tx('计分规则不同', 'Scoring rules differ')],
    ['shape', tx('宽长转换步骤不同', 'Reshaping steps differ')],
  ] as const) {
    const a = treatment(first.recipe, kind)
    if (entries.slice(1).some((e) => !sameRecipe(a, treatment(e.recipe, kind))))
      result.push(message)
  }
  if (
    entries.some(
      (e) =>
        e.inputRows !== first.inputRows ||
        (e.complete != null && first.complete != null && e.complete !== first.complete),
    )
  )
    result.push(
      tx('筛选后行数或所选列完整数不同', 'Filtered row counts or complete-case counts differ'),
    )
  if (entries.some((e) => !sameRecipe(e.recipe, first.recipe)) && !result.length)
    result.push(tx('数据处理步骤不同', 'Data processing steps differ'))
  return result
}

export function checks(items: BookItem[], study: Study | null) {
  const active = items.filter((i) => i.included)
  const entries = Array.from(new Set(active.map((i) => i.source)))
  const first = entries[0]
  if (!first) return []
  const result: string[] = []
  const historical = entries.filter((e) => !isCurrent(e, study))
  if (historical.length)
    result.push(tx('含 {0} 条历史记录', 'Historical results: {0}', historical.length))
  if (entries.some((e) => e.app !== first.app))
    result.push(tx('软件版本不同', 'Software versions differ'))
  if (new Set(entries.map(sourceKey)).size > 1)
    result.push(tx('数据来源不同', 'Data sources differ'))
  result.push(...sheetChecks(entries.filter((entry) => !momentInput(entry))))
  if (active.some((i) => i.kind === 'original'))
    result.push(
      tx(
        '整份报告沿用原显示精度和显著性标记',
        'Full reports keep their original precision and significance marks',
      ),
    )
  if (
    active.some(
      (i) => i.kind === 'chart' && 'series' in i.chart && i.chart.series.some((s) => s.scatter),
    )
  )
    result.push(tx('散点图包含个体观测', 'Scatter plots show individual observations'))
  if (
    active.some(
      (i) =>
        i.kind === 'plot' &&
        ['基础散点图', '散点图矩阵', '平行折线图', '配对连线图', '基础箱线图', '小提琴图'].includes(
          i.spec.page,
        ),
    )
  )
    result.push(
      tx('独立绘图可能显示个体观测', 'Standalone figures may show individual observations'),
    )
  return result
}
export type Section = { item: BookItem; caption: string; notes: string[] }
export function sections(items: BookItem[], settings: BookSettings, study: Study | null) {
  const labels = {
    chart: tx('图', 'Figure'),
    table: tx('表', 'Table'),
    original: tx('报告', 'Report'),
  }
  const counts = { chart: 0, table: 0, original: 0 }
  return items
    .filter((i) => i.included)
    .map((item): Section => {
      const source = item.source
      const notes: string[] = []
      const kind = item.kind === 'plot' ? 'chart' : item.kind
      const caption =
        labels[kind] +
        ' ' +
        ++counts[kind] +
        tx('　', ' · ') +
        (item.title.trim() || bookItemName(item))
      if (item.kind === 'table') {
        const t = item.table
        if (t.n != null) notes.push(tx('N = {0}。{1}', 'N = {0}. {1}', t.n, t.sample))
        else if (t.sample) notes.push(t.sample)
        if (t.counts?.length && !t.headers.some((h) => h === '有效值数' || h === 'Valid n'))
          notes.push(
            tx(
              '按表中行序，有效数分别为 {0}。',
              'Valid counts in row order: {0}.',
              t.counts.join(tx('、', ', ')),
            ),
          )
        if (t.correction)
          notes.push(
            t.correction === '不校正' || t.correction === 'Unadjusted'
              ? tx('未进行多重比较校正。', 'Unadjusted p values.')
              : tx(
                  '多重比较校正采用 {0} 法。',
                  'Multiple-comparison adjustment: {0}.',
                  t.correction,
                ),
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
          notes.push(
            tx('* p < .05，** p < .01，*** p < .001。', '* p < .05, ** p < .01, *** p < .001.'),
          )
      }
      if (settings.provenance) {
        const status = isCurrent(source, study) ? '' : tx('历史结果，', 'Historical result, ')
        notes.push(
          momentInput(source)
            ? tx(
                '{0}，样本协方差矩阵，N = {1}，PsychPen {2}。',
                '{0}, sample covariance matrix, N = {1}, PsychPen {2}.',
                status + bookItemName(item),
                source.inputRows,
                source.app,
              )
            : tx(
                '{0}，筛选后 {1} 行，PsychPen {2}。',
                '{0}, {1} rows after filtering, PsychPen {2}.',
                status + bookItemName(item),
                source.inputRows,
                source.app,
              ),
        )
      }
      if (item.note.trim()) notes.push(item.note.trim())
      return { item, caption, notes }
    })
}
function sectionMarkdown(section: Section, style: TableStyle, png?: string) {
  const { item, caption, notes } = section
  let body = ''
  if (item.kind === 'table') body = tableMarkdown(item.table, style)
  else if (item.kind === 'original')
    body = item.source.report.trim().replace(/^(#{1,4}) /gm, '##$1 ')
  else {
    if (!png) throw new Error(tx('图表尚未生成', 'The chart is not ready.'))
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
          names[j] = [tx('下限', 'Lower'), tx('上限', 'Upper')].map((s) => t.headers[j] + ' ' + s)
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
