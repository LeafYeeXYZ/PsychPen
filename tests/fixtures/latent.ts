import { latentModel, type LatentInput } from '../../src/lib/statistics/latent'

export function runLatent(input: LatentInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(latentModel(input))
}
