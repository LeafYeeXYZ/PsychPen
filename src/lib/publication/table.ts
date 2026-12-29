import { table } from '../calculates/analysisResult'
import { reportLabel } from '../calculates/reportLabel'
import { tx } from '../locale'
import { markS, markP, markCoefficient } from '../utils'

export interface TableStyle {
  digits: number
  stars: boolean
}
const standardStyle: TableStyle = { digits: 3, stars: true }
/**
 * Use plain numbers for counts and indices. Keep estimates and intervals at full precision.
 * 计数和序号用普通数值，估计值和区间保留完整精度。
 */
export type Cell =
  | string
  | number
  | { kind: 'stat' | 'estimate' | 'probability'; value: number; p?: number }
  | { kind: 'coefficients'; values: number[] }
  | { kind: 'interval'; lower: number; upper: number; estimate: boolean }
export interface ResultTable {
  id: string
  title: string
  headers: string[]
  rows: Cell[][]
  sample: string
  n?: number
  counts?: number[]
  confidence?: number
  correction?: string
  notes?: string[]
  precision?: number
}
export function value(x: number | undefined, p?: number, missing = '—'): Cell {
  if (x == null || Number.isNaN(x)) return missing
  if (!Number.isFinite(x)) return x > 0 ? '+∞' : '−∞'
  return { kind: 'stat', value: x, p: Number.isFinite(p) ? p : undefined }
}
export function estimate(x: number, p?: number): Cell {
  return Number.isFinite(x)
    ? { kind: 'estimate', value: x, p: Number.isFinite(p) ? p : undefined }
    : '—'
}
export function probability(x: number, missing = '—'): Cell {
  return Number.isFinite(x) ? { kind: 'probability', value: x } : missing
}
export function bounds(lower: number, upper: number, asEstimate = true): Cell {
  return Number.isFinite(lower) && Number.isFinite(upper)
    ? { kind: 'interval', lower, upper, estimate: asEstimate }
    : '—'
}
/**
 * In Markdown, escape text cells and apply formatting only to numeric results.
 * 输出 Markdown 时转义文本单元格，仅为数值结果添加格式标记。
 */
export function display(cell: Cell, style: TableStyle, markdown = false): string {
  if (typeof cell === 'string') return markdown ? reportLabel(cell) : cell
  if (typeof cell === 'number') return String(cell)
  const digits = style.digits
  const number = (x: number, asEstimate: boolean, p?: number) =>
    (asEstimate ? markCoefficient : markS)(x, style.stars ? p : undefined, true, digits)
  let result: string
  if (cell.kind === 'coefficients')
    result = cell.values
      .map((v, i) => 'b' + i + ' = ' + number(v, true) + (i ? '' : tx(' (截距)', ' (intercept)')))
      .join(markdown ? '<br />' : '\n')
  else if (cell.kind === 'interval')
    result =
      '[' + number(cell.lower, cell.estimate) + ', ' + number(cell.upper, cell.estimate) + ']'
  else if (cell.kind === 'probability') result = markP(cell.value, true, digits, style.stars)
  else result = number(cell.value, cell.kind === 'estimate', cell.p)
  return markdown ? result : result.replace(/<\/?i>/g, '')
}
export function tableMarkdown(
  t: ResultTable,
  style: TableStyle = { ...standardStyle, digits: t.precision ?? 3 },
) {
  return table(
    t.headers.map(reportLabel),
    t.rows.map((row) => row.map((c) => display(c, style, true))),
  )
}
