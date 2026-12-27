import { conditionalAnalysis } from '../src/lib/calculates/conditional'
import { multipleMediationAnalysis } from '../src/lib/calculates/multipleMediation'
import { profileReport } from '../src/lib/calculates/runProfiles'
import { mediationAnalysis } from '../src/lib/calculates/testReports'
import type { DataRow } from '../src/types'

export { activeWorkers } from '../src/lib/calculates/task'

export function run(rows: DataRow[], task: string, B: number, signal: AbortSignal) {
  const params = { x: '支持', m: '动机', y: '投入', B, seed: 2026 }
  switch (task) {
    case 'simple':
      return mediationAnalysis(rows, params, signal)
    case 'parallel':
      return multipleMediationAnalysis(
        rows,
        { ...params, mediators: ['动机', '效能'], model: 'parallel' },
        signal,
      )
    case 'model7':
      return conditionalAnalysis(
        rows,
        { ...params, w: '效能', kind: 'continuous', stage: 'first' },
        signal,
      )
    case 'profiles':
      return profileReport(
        rows,
        {
          variables: ['动机', '效能'],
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
