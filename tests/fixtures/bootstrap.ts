import {
  conditional,
  type ConditionalJob,
} from '../../packages/psychpen/src/core/mediation/conditional'
import { multiple, type MultipleJob } from '../../packages/psychpen/src/core/mediation/multiple'

export function runConditional(job: ConditionalJob, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(conditional(job))
}
export function runMultiple(job: MultipleJob, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(multiple(job))
}
