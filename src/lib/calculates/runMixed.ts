import type { mixedModel, MixedInput } from 'psychpen/mixed'

import { getLanguage } from '../locale'
import { runWorker } from './task'

export function runMixed(input: MixedInput, signal: AbortSignal) {
  const { outcome, ids, slope, time, fixed } = input
  const transfer = [outcome.buffer, ids.buffer, ...fixed.map((c) => c.buffer)]
  if (slope) transfer.push(slope.buffer)
  if (time) transfer.push(time.buffer)
  return runWorker<ReturnType<typeof mixedModel>>(
    () =>
      new Worker(new URL('./mixed.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
    [...new Set(transfer)],
  )
}
