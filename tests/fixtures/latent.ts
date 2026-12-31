import { latentModel, type LatentInput } from 'psychpen/sem'

import { advancedSemInput, type AdvancedSemSettings } from '../../src/lib/calculates/advancedSem'
import { advancedSemTask } from '../../src/lib/calculates/advancedSemTask'
import type { DataRow } from '../../src/types'

export function runAdvancedSem(rows: DataRow[], options: AdvancedSemSettings, signal: AbortSignal) {
  signal.throwIfAborted()
  return advancedSemTask(advancedSemInput(rows, options), () => {})
}

export function runLatent(input: LatentInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(latentModel(input))
}
