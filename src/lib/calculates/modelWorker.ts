import { tx } from '../locale'
import type { WorkerReply } from './task'

export function modelWorker<Input>(
  fit: (input: Input, progress: (message: string) => void) => unknown,
) {
  async function run({ data }: MessageEvent<Input>) {
    let next = 0
    const progress = (message: string) => {
      const now = performance.now()
      if (now < next) return
      next = now + 100
      globalThis.postMessage({ progress: message })
    }
    let reply: WorkerReply<unknown>
    try {
      reply = { result: await fit(data, progress) }
    } catch (error) {
      reply = {
        error:
          error instanceof Error
            ? error.message
            : tx(
                '模型估计失败，请检查数据和模型设定',
                'Model fit failed. Check the data and model settings',
              ),
      }
    }
    globalThis.postMessage(reply)
  }
  return (event: MessageEvent<Input>) => {
    void run(event)
  }
}
