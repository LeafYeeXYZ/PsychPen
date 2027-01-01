import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { profileReport } from '../src/lib/calculates/runProfiles'
import { mediationAnalysis } from '../src/lib/calculates/testReports'
import type { DataRow } from '../src/types'

export { activeWorkers } from '../src/lib/calculates/task'

export function run(rows: DataRow[], task: string, B: number, signal: AbortSignal) {
  const params = { x: 'Speed', m: 'Attention', y: 'Memory', B, seed: 2026 }
  switch (task) {
    case 'simple':
      return mediationAnalysis(rows, params, signal)
    case 'parallel':
      return multipleMediationAnalysis(
        rows,
        { ...params, mediators: ['Attention', 'Verbal'], model: 'parallel' },
        signal,
      )
    case 'firstStage':
      return conditionalAnalysis(
        rows,
        { ...params, w: 'Verbal', kind: 'continuous', stage: 'first' },
        signal,
      )
    case 'profiles':
      return profileReport(
        rows,
        {
          variables: ['Attention', 'Verbal'],
          maxClasses: 4,
          starts: 20,
          variance: 'equal',
          scale: 'z',
          seed: 1234,
        },
        signal,
      )
    default:
      throw Error('未知任务')
  }
}
