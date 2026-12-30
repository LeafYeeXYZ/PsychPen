import { conditional, multiple, type ConditionalJob, type MultipleJob } from 'psychpen/mediation'

export function runConditional(job: ConditionalJob, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(conditional(job))
}
export function runMultiple(job: MultipleJob, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(multiple(job))
}
