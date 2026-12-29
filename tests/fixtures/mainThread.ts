// Only the scheduler changes in the benchmark. Fitting, sampling and reporting stay identical.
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
