import { getLanguage } from '../locale'
import type { CfaInput, CfaResult, LatentInput, SemInput, SemResult } from '../statistics/latent'
import { runWorker } from './task'

export function runLatent(input: CfaInput, signal: AbortSignal): Promise<CfaResult>
export function runLatent(input: SemInput, signal: AbortSignal): Promise<SemResult>
export function runLatent(input: LatentInput, signal: AbortSignal) {
  return runWorker<CfaResult | SemResult>(
    () =>
      new Worker(new URL('./latent.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
    input.groups.flatMap((group) => group.map((col) => col.buffer)),
  )
}
