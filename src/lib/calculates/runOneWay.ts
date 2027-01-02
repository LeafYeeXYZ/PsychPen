import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import type { OneWayAnovaOptions } from './analysisOptions'
import { buildOneWayAnova, oneWayInput } from './analysisReports'
import type { AnalysisOutput } from './analysisResult'
import { runWorker } from './task'

export async function runOneWay(rows: DataRow[], options: OneWayAnovaOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const input = oneWayInput(rows, options)
  if (!options.contrast || typeof Worker === 'undefined') return buildOneWayAnova(input)
  return runWorker<AnalysisOutput>(
    () =>
      new Worker(new URL('./oneWay.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
