import { uniqueVariables } from 'psychpen/descriptive'

import { useData } from '../../hooks/useData'
import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import { buildMissingReport } from './missingDataReport'
import { sourceRows } from './sourceRows'
import { runWorker } from './task'

export function runMissingData(
  rows: DataRow[],
  { variables, mcar }: { variables: string[]; mcar: boolean },
  signal: AbortSignal,
  unfiltered = useData.getState().unfiltered,
) {
  signal.throwIfAborted()
  uniqueVariables(variables)
  const input = {
    variables,
    mcar,
    indices: sourceRows(rows, unfiltered),
    matrix: rows.map((row) => variables.map((v) => (Object.hasOwn(row, v) ? row[v] : undefined))),
  }
  if (typeof Worker === 'undefined') return buildMissingReport(input)
  return runWorker<ReturnType<typeof buildMissingReport>>(
    () =>
      new Worker(new URL('./missingData.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
