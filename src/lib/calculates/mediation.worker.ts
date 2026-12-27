import { buildMediationReport, type MediationInput } from './mediationReport'
import type { WorkerReply } from './task'
globalThis.addEventListener('message', ({ data }: MessageEvent<MediationInput>) => {
  let result: WorkerReply<string>
  try {
    result = { result: buildMediationReport(data) }
  } catch (error) {
    result = { error: error instanceof Error ? error.message : '中介效应计算失败' }
  }
  globalThis.postMessage(result)
})
