import { mixedModel, type MixedInput } from '../../src/lib/statistics/mixed'
export function runMixed(input: MixedInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(mixedModel(input))
}
