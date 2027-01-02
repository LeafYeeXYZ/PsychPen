import { useData } from '../../hooks/useData'
import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import { buildScreeningReport, screeningInput, type ScreeningForm } from './screeningReport'
import { sourceRows } from './sourceRows'
import { runWorker } from './task'

export function runScreening(rows: DataRow[], settings: ScreeningForm, signal: AbortSignal) {
  signal.throwIfAborted()
  const input = screeningInput(rows, settings, sourceRows(rows, useData.getState().unfiltered))
  if (typeof Worker !== 'undefined' && rows.length * settings.variables.length > 100_000) {
    return runWorker<ReturnType<typeof buildScreeningReport>>(
      () =>
        new Worker(new URL('./screening.worker.ts', import.meta.url), {
          type: 'module',
          name: 'psychpen-' + getLanguage(),
        }),
      input,
      signal,
    )
  }
  return buildScreeningReport(input)
}
