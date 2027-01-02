import type { PermutationOptions } from 'psychpen/tests'

import { getLanguage } from '../locale'
import { buildPermutation, type PermutationInput } from './permutationReport'
import { runWorker } from './task'

export type PermutationSettings = Omit<PermutationOptions, 'method'> & {
  permutation?: PermutationOptions['method'] | 'none'
}

export function permutationOptions({
  permutation,
  permutations,
  seed,
  alternative,
}: PermutationSettings) {
  if (!permutation || permutation === 'none') return
  return { method: permutation, permutations, seed, alternative }
}

export function runPermutation(input: PermutationInput, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!signal || typeof Worker === 'undefined') return buildPermutation(input)
  return runWorker<ReturnType<typeof buildPermutation>>(
    () =>
      new Worker(new URL('./permutation.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
