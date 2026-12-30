import { mixedModel, type MixedInput } from 'psychpen/mixed'

export function runMixed(input: MixedInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(mixedModel(input))
}
