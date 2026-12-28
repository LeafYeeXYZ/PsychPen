import type { DataRow, Variable } from '../../types'
import { runWorker } from '../calculates/task'
import { getLanguage } from '../locale'
import { yieldToPaint } from '../utils'
import type { Figure } from './paper'
import type { PlotSpec } from './schema'

export interface PlotJob {
  spec: PlotSpec
  rows: DataRow[]
  cols: Variable[]
}
const columns = new Set([
  'variable',
  'variables',
  'group',
  'dataVar',
  'groupVar',
  'stackVar',
  'xVar',
  'yVar',
  'zVar',
  'controls',
  'moderator',
  'estimate',
  'lower',
  'upper',
  'subject',
])

export function plotColumns(spec: PlotSpec) {
  const names = new Set<string>()
  for (const [key, value] of Object.entries(spec))
    if (columns.has(key)) {
      if (Array.isArray(value)) for (const s of value) names.add(s)
      else if (typeof value === 'string') names.add(value)
    }
  return names
}
export async function generateFigure({ spec, rows, cols }: PlotJob, signal: AbortSignal) {
  signal.throwIfAborted()
  if (rows.length < 3000 && spec.page !== '相关热图' && spec.page !== '调节效应区间图') {
    const { drawPlot } = await import('./draw')
    signal.throwIfAborted()
    return drawPlot(spec, rows, cols)
  }
  const names = plotColumns(spec)
  const selected = cols.filter((c) => names.has(c.name)).map(({ name, type }) => ({ name, type }))
  const data: DataRow[] = []
  for (let i = 0; i < rows.length; i++) {
    if (i % 10000 === 0) await yieldToPaint(signal)
    const row: DataRow = Object.create(null)
    for (const c of selected) row[c.name] = rows[i][c.name]
    data.push(row)
  }
  return runWorker<Figure>(
    () =>
      new Worker(new URL('./figure.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    { spec, rows: data, cols: selected },
    signal,
  )
}
