import { mediationReport, type MediationInput } from './mediationReport'

export type MediationResult = { report: string } | { error: string }
globalThis.addEventListener('message', ({ data }: MessageEvent<MediationInput>) => {
  let result: MediationResult
  try {
    result = { report: mediationReport(data) }
  } catch (error) {
    result = { error: error instanceof Error ? error.message : '中介效应计算失败' }
  }
  globalThis.postMessage(result)
})
