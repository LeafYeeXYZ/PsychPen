import { latentModel, type LatentInput } from 'psychpen/sem'

export function runLatent(input: LatentInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(latentModel(input))
}
