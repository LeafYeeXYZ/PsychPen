import { getLanguage } from '../locale'
import type { conditional, ConditionalJob } from '../statistics/mediation/conditional'
import type { multiple, MultipleJob } from '../statistics/mediation/multiple'
import { runWorker } from './task'

const worker = () =>
  new Worker(new URL('./bootstrap.worker.ts', import.meta.url), {
    type: 'module',
    name: 'psychpen-' + getLanguage(),
  })
export function runConditional(job: ConditionalJob, signal: AbortSignal) {
  return runWorker<ReturnType<typeof conditional>>(
    worker,
    job,
    signal,
    job.columns.map((v) => v.buffer),
  )
}

export function runMultiple(job: MultipleJob, signal: AbortSignal) {
  return runWorker<ReturnType<typeof multiple>>(
    worker,
    job,
    signal,
    job.groups.flatMap((group) => group.map((v) => v.buffer)),
  )
}
