// Node 下直接运行与浏览器 Worker 相同的函数。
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
