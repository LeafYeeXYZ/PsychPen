import { conditional, type ConditionalJob } from 'psychpen/mediation'
import { multiple, type MultipleJob } from 'psychpen/mediation'

import { tx } from '../locale'
import type { WorkerReply } from './task'

globalThis.addEventListener('message', ({ data }: MessageEvent<ConditionalJob | MultipleJob>) => {
  let reply: WorkerReply<ReturnType<typeof conditional | typeof multiple>>
  try {
    let next = 0
    const progress = (step: number, total: number) => {
      const now = performance.now()
      if (now < next) return
      next = now + 100
      globalThis.postMessage({
        progress: tx('Bootstrap 抽样 {0} / {1}', 'Bootstrap sample {0} / {1}', step, total),
      })
    }
    reply = { result: 'groups' in data ? multiple(data, progress) : conditional(data, progress) }
  } catch (error) {
    reply = {
      error:
        error instanceof Error
          ? error.message
          : tx('中介模型估计失败', 'Mediation model estimation failed'),
    }
  }
  globalThis.postMessage(reply)
})
