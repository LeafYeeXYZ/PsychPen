import { tx } from '../locale'
import { buildProfileReport, type ProfileJob } from './profileReport'
import type { WorkerReply } from './task'

globalThis.addEventListener('message', ({ data }: MessageEvent<ProfileJob>) => {
  let reply: WorkerReply<ReturnType<typeof buildProfileReport>>
  try {
    let next = 0
    reply = {
      result: buildProfileReport(data, (progress) => {
        const now = performance.now()
        if (now < next) return
        next = now + 100
        globalThis.postMessage({ progress })
      }),
    }
  } catch (error) {
    reply = {
      error:
        error instanceof Error
          ? error.message
          : tx('潜在剖面分析失败', 'Latent profile analysis failed'),
    }
  }
  globalThis.postMessage(reply)
})
