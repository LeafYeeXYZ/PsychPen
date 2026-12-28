import { getLanguage } from '../locale'
import type { FactorInput, exploratory, omega } from '../statistics/factors'
import { runWorker } from './task'

export type OmegaInput = { groups: Float64Array[][]; factors?: number }
function start() {
  return new Worker(new URL('./factors.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
}
export function runExploratory(input: FactorInput, signal: AbortSignal) {
  return runWorker<ReturnType<typeof exploratory>>(
    start,
    input,
    signal,
    input.columns.map((c) => c.buffer),
  )
}
export function runOmega(
  groups: Float64Array[][],
  factors: number | undefined,
  signal: AbortSignal,
) {
  return runWorker<ReturnType<typeof omega>[]>(
    start,
    { groups, factors },
    signal,
    groups.flatMap((g) => g.map((c) => c.buffer)),
  )
}
