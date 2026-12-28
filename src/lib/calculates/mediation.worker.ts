import { tx } from '../locale'
import { buildMediationReport, type MediationInput } from './mediationReport'
import type { WorkerReply } from './task'
globalThis.addEventListener('message', ({ data }: MessageEvent<MediationInput>) => {
  let result: WorkerReply<ReturnType<typeof buildMediationReport>>
  try {
    result = { result: buildMediationReport(data) }
  } catch (error) {
    result = {
      error:
        error instanceof Error
          ? error.message
          : tx('中介效应计算失败', 'Mediation analysis failed'),
    }
  }
  globalThis.postMessage(result)
})
