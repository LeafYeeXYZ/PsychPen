import { table as markdownTable } from '../calculates/analysisResult'
import { reportHeader, reportLabel } from '../calculates/reportLabel'
import { tx } from '../locale'
import { markS, markP, markCoefficient, markBounded, formatPair } from '../utils'

/**
 * Use plain numbers for counts and indices. Keep estimates and intervals at full precision.
 * 计数和序号用普通数值，估计值和区间保留完整精度。
 */
export type Cell =
  | string
  | number
  | { kind: 'stat' | 'estimate'; value: number; p?: number; boundedDigits?: number }
  | { kind: 'probability'; value: number; alpha?: number }
  | { kind: 'formatted'; value: number; markdown: string }
  | {
      kind: 'compound'
      values: (number | '−∞' | '+∞' | null)[]
      headers: string[]
      markdown: string
    }
  | { kind: 'coefficients'; values: number[] }
  | { kind: 'interval'; lower: number; upper: number; estimate: boolean; boundedDigits?: number }
export interface ResultTable {
  id: string
  title: string
  headers: string[]
  /**
   * Number of identifying columns to repeat when a wide table splits.
   *
   * 宽表分段时重复的标识列数。
   */
  repeat?: number
  rows: Cell[][]
  sample: string
  n?: number
  counts?: number[]
  confidence?: number
  correction?: string
  notes?: string[]
}
export function value(x: number | undefined, missing = '—'): Cell {
  if (x == null || Number.isNaN(x)) return missing
  if (!Number.isFinite(x)) return x > 0 ? '+∞' : '−∞'
  return { kind: 'stat', value: x }
}
export function estimate(x: number): Cell {
  return Number.isFinite(x) ? { kind: 'estimate', value: x } : '—'
}
export function bounded(x: number | undefined, p?: number, digits = 2): Cell {
  if (x == null || !Number.isFinite(x)) return '—'
  return { kind: 'estimate', value: x, p, boundedDigits: digits }
}
export function boundedCI(lower: number, upper: number, digits = 2): Cell {
  return Number.isFinite(lower) && Number.isFinite(upper)
    ? { kind: 'interval', lower, upper, estimate: true, boundedDigits: digits }
    : '—'
}
export function probability(x: number, missing = '—', alpha?: number): Cell {
  return Number.isFinite(x) ? { kind: 'probability', value: x, alpha } : missing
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
export function display(cell: Cell, markdown = false): string {
  if (typeof cell === 'string') return markdown ? reportLabel(cell) : cell
  if (typeof cell === 'number') return String(cell)
  let result: string
  if (cell.kind === 'formatted' || cell.kind === 'compound') result = cell.markdown
  else if (cell.kind === 'coefficients')
    result = cell.values
      .map(
        (v, i) => 'b' + i + ' = ' + markCoefficient(v) + (i ? '' : tx(' (截距)', ' (intercept)')),
      )
      .join(markdown ? '<br />' : '\n')
  else if (cell.kind === 'interval') {
    const { lower, upper, boundedDigits } = cell
    const digits = boundedDigits ?? (cell.estimate ? 3 : 2)
    result = '[' + formatPair(lower, upper, digits, boundedDigits !== undefined).join(', ') + ']'
  } else if (cell.kind === 'probability') result = markP(cell.value, cell.alpha)
  else if (cell.boundedDigits !== undefined)
    result = markBounded(cell.value, cell.p, cell.boundedDigits)
  else result = (cell.kind === 'estimate' ? markCoefficient : markS)(cell.value, cell.p)
  return markdown
    ? result
    : result
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/?(?:i|b|span|strong|em|sub|sup)\b[^>]*>/gi, '')
}
export function tableMarkdown(t: ResultTable) {
  return markdownTable(
    t.headers.map(reportHeader),
    t.rows.map((row) => row.map((c) => display(c, true))),
  )
}

// Only pass formatted numeric output here. User labels are ordinary string cells.
export function formatted(x: number, markdown: string): Cell {
  return Number.isFinite(x) ? { kind: 'formatted', value: x, markdown } : '—'
}
export function compound(values: number[], headers: string[], markdown: string): Cell {
  return {
    kind: 'compound',
    values: values.map((v) =>
      Number.isFinite(v) ? v : v === Infinity ? '+∞' : v === -Infinity ? '−∞' : null,
    ),
    headers,
    markdown,
  }
}
export function openBounds(low: number, high: number, asEstimate = false): Cell {
  const format = asEstimate ? markCoefficient : markS
  const labels = [tx('下限', 'Lower'), tx('上限', 'Upper')]
  if (low === -Infinity && Number.isFinite(high))
    return compound([low, high], labels, `(−∞, ${format(high)}]`)
  if (high === Infinity && Number.isFinite(low))
    return compound([low, high], labels, `[${format(low)}, +∞)`)
  return bounds(low, high, asEstimate)
}

export function createTables(tables: ResultTable[] = []) {
  function table(title: string, headers: string[], rows: Cell[][]) {
    const result = { id: 'table' + (tables.length + 1), title, headers, rows, sample: '' }
    tables.push(result)
    return tableMarkdown(result)
  }
  return { tables, table }
}
