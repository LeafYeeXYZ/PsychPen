// 只供浏览器基准构建替换调度层。拟合、抽样和报告仍使用正式实现。
import { buildMediationReport, type MediationInput } from '../../src/lib/calculates/mediationReport'
import {
  buildProfileReport,
  profileInput,
  type ProfileOptions,
} from '../../src/lib/calculates/profileReport'
import type { DataRow } from '../../src/types'

export { runConditional, runMultiple } from './bootstrap'
export function runMediation(input: MediationInput, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(buildMediationReport(input))
}
export function profileReport(rows: DataRow[], options: ProfileOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  return Promise.resolve(buildProfileReport(profileInput(rows, options)))
}
