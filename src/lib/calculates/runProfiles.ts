import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import { profileInput, type ProfileOptions, type buildProfileReport } from './profileReport'
import { runWorker } from './task'

export function profileReport(rows: DataRow[], opt: ProfileOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const input = profileInput(rows, opt)
  return runWorker<ReturnType<typeof buildProfileReport>>(
    () =>
      new Worker(new URL('./profiles.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
    input.columns.map((col) => col.buffer),
  )
}
