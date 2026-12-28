import { latentModel, type LatentInput } from '../../packages/psychpen/src/core/latent'

export function runLatent(input: LatentInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(latentModel(input))
}
