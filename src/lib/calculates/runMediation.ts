import type { MediationInput } from './mediationReport'
import { runWorker } from './task'

export function runMediation(input: MediationInput, signal: AbortSignal) {
  return runWorker<string>(
    () => new Worker(new URL('./mediation.worker.ts', import.meta.url), { type: 'module' }),
    input,
    signal,
  )
}
