import { uniqueVariables } from 'psychpen/descriptive'

import { useData } from '../../hooks/useData'
import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { getLanguage } from '../locale'
import type { AnalysisOutput } from './analysisResult'
import type { OutlierSettings } from './outlierSettings'
import { sourceRows } from './sourceRows'
import { runWorker } from './task'

function outlierInput(rows: DataRow[], options: OutlierSettings, unfiltered?: DataRow[]) {
  uniqueVariables(options.variables)
  return {
    options,
    indices: sourceRows(rows, unfiltered),
    columns: options.variables.map((name) =>
      rows.map((row) => {
        const value = Object.hasOwn(row, name) ? row[name] : undefined
        return value == null ? undefined : numericValue(value)
      }),
    ),
  }
}
export type OutlierInput = ReturnType<typeof outlierInput>

export async function runOutliers(
  rows: DataRow[],
  options: OutlierSettings,
  signal: AbortSignal,
  unfiltered = useData.getState().unfiltered,
) {
  signal.throwIfAborted()
  const input = outlierInput(rows, options, unfiltered)
  if (typeof Worker === 'undefined') {
    const { outlierReport } = await import('./outlierReport')
    signal.throwIfAborted()
    return outlierReport(input)
  }
  return runWorker<AnalysisOutput>(
    () =>
      new Worker(new URL('./outliers.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
