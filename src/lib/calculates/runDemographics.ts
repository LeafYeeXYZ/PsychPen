import type { DemographicOptions } from 'psychpen/demographics'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { getLanguage } from '../locale'
import type { AnalysisOutput } from './analysisResult'
import { uniqueVariables } from './groups'
import { runWorker } from './task'

type Options = DemographicOptions & { groups: string[]; outcomes: string[] }

function demographicInput(rows: DataRow[], options: Options) {
  const { groups, outcomes } = options
  uniqueVariables([...groups, ...outcomes])
  return {
    options,
    groups: groups.map((name) => rows.map((row) => row[name])),
    outcomes: outcomes.map((name) =>
      rows.map((row) => {
        const v = row[name]
        return v === undefined ? undefined : numericValue(v)
      }),
    ),
  }
}
export type DemographicInput = ReturnType<typeof demographicInput>

export async function runDemographics(rows: DataRow[], options: Options, signal: AbortSignal) {
  signal.throwIfAborted()
  const input = demographicInput(rows, options)
  if (typeof Worker === 'undefined') {
    const { demographicReport } = await import('./demographicReport')
    signal.throwIfAborted()
    return demographicReport(input)
  }
  return runWorker<AnalysisOutput>(
    () =>
      new Worker(new URL('./demographics.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
