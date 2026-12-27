import { conditional, type ConditionalJob } from '../statistics/mediation/conditional'
import { multiple, type MultipleJob } from '../statistics/mediation/multiple'
import type { WorkerReply } from './task'

globalThis.addEventListener('message', ({ data }: MessageEvent<ConditionalJob | MultipleJob>) => {
  let reply: WorkerReply<ReturnType<typeof conditional | typeof multiple>>
  try {
    let next = 0
    const progress = (step: number, total: number) => {
      const now = performance.now()
      if (now < next) return
      next = now + 100
      globalThis.postMessage({ progress: `Bootstrap 抽样 ${step} / ${total}` })
    }
    reply = { result: 'groups' in data ? multiple(data, progress) : conditional(data, progress) }
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : '中介模型估计失败' }
  }
  globalThis.postMessage(reply)
})
