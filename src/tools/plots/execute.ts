import { requestPlot } from '../../hooks/usePlotRequest'
import { plotFields } from '../../lib/plots/fields'
import type { DataRow, Variable } from '../../types'
import { preparePlot } from './current'
export { plotFields } from '../../lib/plots/fields'

export async function executePlot(
  raw: unknown,
  cols: Variable[],
  rows: DataRow[],
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { plot, previous } = preparePlot(raw)
  const values = { ...previous, ...plotFields(plot, cols, rows) }
  await requestPlot(plot.page, values, signal)
  return { page: plot.page, values }
}
