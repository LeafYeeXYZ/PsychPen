import type { MediationResult } from './mediation.worker'
import type { MediationInput } from './mediationReport'

/** UI 和 AI 共用同一计算入口，终止任务时同时释放 Worker 的样本内存。 */
export async function runMediation(input: MediationInput, signal: AbortSignal) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('./mediation.worker.ts', import.meta.url), { type: 'module' })
  const { promise, resolve, reject } = Promise.withResolvers<string>()
  const cancel = () => reject(signal.reason)
  try {
    signal.addEventListener('abort', cancel, { once: true })
    worker.addEventListener('message', ({ data }: MessageEvent<MediationResult>) => {
      if ('error' in data) reject(new Error(data.error))
      else resolve(data.report)
    })
    worker.addEventListener('error', (event) =>
      reject(new Error(event.message || '计算模块加载失败')),
    )
    worker.postMessage(input)
    return await promise
  } finally {
    signal.removeEventListener('abort', cancel)
    worker.terminate()
  }
}
