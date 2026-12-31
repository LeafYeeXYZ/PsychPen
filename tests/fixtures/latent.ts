import { compareSem, latentModel, type LatentInput } from 'psychpen/sem'

import { advancedSemInput, type AdvancedSemSettings } from '../../src/lib/calculates/advancedSem'
import type { DataRow } from '../../src/types'

export function runAdvancedSem(rows: DataRow[], options: AdvancedSemSettings, signal: AbortSignal) {
  signal.throwIfAborted()
  const { specs, data } = advancedSemInput(rows, options)
  return Promise.resolve({ ...compareSem(data, specs), specs })
}

export function runLatent(input: LatentInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(latentModel(input))
}
