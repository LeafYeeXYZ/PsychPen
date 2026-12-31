import type {
  CfaInput,
  CfaResult,
  LatentInput,
  SemComparison,
  SemInput,
  SemResult,
} from 'psychpen/sem'

import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import { advancedSemInput, type AdvancedSemSettings } from './advancedSem'
import { runWorker } from './task'

function latentWorker() {
  return new Worker(new URL('./latent.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
}

export async function runAdvancedSem(
  rows: DataRow[],
  options: AdvancedSemSettings,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const input = advancedSemInput(rows, options)
  const result = await runWorker<SemComparison>(latentWorker, input, signal)
  return { ...result, specs: input.specs }
}

export function runLatent(input: CfaInput, signal: AbortSignal): Promise<CfaResult>
export function runLatent(input: SemInput, signal: AbortSignal): Promise<SemResult>
export function runLatent(input: LatentInput, signal: AbortSignal) {
  return runWorker<CfaResult | SemResult>(
    latentWorker,
    input,
    signal,
    input.groups.flatMap((group) => group.map((col) => col.buffer)),
  )
}
