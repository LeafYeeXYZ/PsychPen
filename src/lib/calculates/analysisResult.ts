import { tx } from '../locale'
import type { ResultTable } from '../publication/table'
import { formatPair, markCoefficient, markP, markS } from '../utils'

/**
 * Local chart data, stored separately from the Markdown report.
 * 本地绘图数据，与 Markdown 报告分开保存。
 */
export interface ReportChart {
  title: string
  x: string
  y: string
  categories?: string[]
  companion?: ReportChart
  vectors?: { name: string; x: number; y: number }[]
  vectorLabel?: string
  dendrogram?: {
    merges: { left: number; right: number; height: number }[]
    order: number[]
    cases: number[]
    clusters: number
  }
  missingMap?: {
    counts: number[]
    rates: number[]
    observed: string
    missing: string
    note: string
  }
  series: {
    name: string
    data: number[] | [number, number][]
    scatter?: boolean
    cases?: number[]
    panel?: string
    intervals?: [number, number][]
  }[]
}
export interface DerivedColumn {
  name: string
  values: (number | string | undefined)[]
}
export interface AnalysisOutput {
  report: string
  tables?: ResultTable[]
  chart?: ReportChart
  /**
   * Row scores or classifications for the current result only. Excluded from statistical reports.
   *
   * 逐行得分或分类仅用于当前结果，不加入统计报告。
   */
  derived?: DerivedColumn[]
  attachment?: Blob
}
export type AnalysisResult = string | AnalysisOutput

export function analysisOutput(result: AnalysisResult): AnalysisOutput {
  return typeof result === 'string' ? { report: result, chart: undefined } : result
}

const line = (cells: (number | string)[]) => '| ' + cells.join(' | ') + ' |'

export function table(headers: string[], rows: (number | string)[][]) {
  return [line(headers), line(headers.map(() => ':---:')), ...rows.map(line)].join('\n')
}

export function stat(value: number) {
  return Number.isFinite(value) ? markS(value) : '—'
}
export function coefficient(value: number) {
  return Number.isFinite(value) ? markCoefficient(value) : '—'
}
export function probability(p: number) {
  return Number.isFinite(p) ? markP(p) : '—'
}
export function interval(low: number, high: number) {
  return Number.isFinite(low) && Number.isFinite(high)
    ? '[' + formatPair(low, high).join(', ') + ']'
    : '—'
}

export function sampleSize(n: number, total: number) {
  return tx(
    '纳入 {0} 条完整记录{1}。',
    'Complete cases: {0}{1}. ',
    n,
    n === total ? '' : tx('，因缺失排除 {0} 条', ', excluded for missing data: {0}', total - n),
  )
}
