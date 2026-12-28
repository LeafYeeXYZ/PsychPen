import { exploratory, omega, type FactorInput } from '../../packages/psychpen/src/core/factors'
export function runExploratory(input: FactorInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(exploratory(input))
}
export function runOmega(
  groups: Float64Array[][],
  factors: number | undefined,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  return Promise.resolve(groups.map((columns) => omega(columns, factors)))
}
