import { markCoefficient, markP, markS } from '../utils'

/** 图形只交给本地绘图组件。复制、下载和向助手返回的内容仍是纯 Markdown。 */
export interface ReportChart {
  title: string
  x: string
  y: string
  categories?: string[]
  series: { name: string; data: number[] | [number, number][]; scatter?: boolean }[]
}
export type AnalysisResult = string | { report: string; chart: ReportChart }

export function analysisOutput(result: AnalysisResult): { report: string; chart?: ReportChart } {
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
    ? `[${coefficient(low)}, ${coefficient(high)}]`
    : '—'
}

export function sampleSize(n: number, total: number) {
  return `纳入 ${n} 条完整记录${n === total ? '' : `，因缺失排除 ${total - n} 条`}。`
}
