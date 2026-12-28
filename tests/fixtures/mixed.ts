import { mixedModel, type MixedInput } from '../../packages/psychpen/src/core/mixed'
export function runMixed(input: MixedInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(mixedModel(input))
}
