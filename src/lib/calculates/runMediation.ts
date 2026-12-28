import { getLanguage } from '../locale'
import type { MediationInput, buildMediationReport } from './mediationReport'
import { runWorker } from './task'

export function runMediation(input: MediationInput, signal: AbortSignal) {
  return runWorker<ReturnType<typeof buildMediationReport>>(
    () =>
      new Worker(new URL('./mediation.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
