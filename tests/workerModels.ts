import { cfaReport } from '../src/lib/calculates/cfaReport'
import { efaReport } from '../src/lib/calculates/efaReport'
import { longitudinalReport, multilevelReport } from '../src/lib/calculates/mixed'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { structuralReport } from '../src/lib/calculates/structural'
import type { DataRow } from '../src/types'

export { activeWorkers } from '../src/lib/calculates/task'

const variables = ['N1', 'N2', 'N3', 'N4', 'A2', 'A3', 'A4', 'A5']
const factors = [
  { name: 'F1', items: variables.slice(0, 4) },
  { name: 'F2', items: variables.slice(4) },
]

export function run(rows: DataRow[], task: string, B: number, signal: AbortSignal) {
  switch (task) {
    case 'omega':
      return homoReliabilityReport(
        rows,
        { variables, calculateOmega: true, manualNFactors: 3 },
        signal,
      )
    case 'efa':
      return efaReport(
        rows,
        {
          variables,
          ordinal: true,
          extraction: 'minres',
          rotation: 'oblimin',
          factors: 2,
          compare: [1],
          iterations: B,
          seed: 2026,
        },
        signal,
      )
    case 'hlm':
      return multilevelReport(
        rows,
        {
          cluster: 'School',
          center: 'grand',
          within: ['SES'],
          between: ['MEANSES'],
          interaction: 'SES',
          moderator: 'MEANSES',
          y: 'MathAch',
        },
        signal,
      )
    case 'lmm':
      return longitudinalReport(
        rows,
        {
          subject: 'Subject',
          time: 'Days',
          group: 'Day0Group',
          reference: 'Faster',
          controls: ['Day1'],
          y: 'Reaction',
          random: 'slope',
        },
        signal,
      )
    case 'cfa':
      return cfaReport(rows, { factors, estimator: 'MLR', missing: 'listwise' }, signal)
    case 'cfaOrdinal':
      return cfaReport(
        rows,
        { factors, estimator: 'WLSMV', missing: 'listwise', group: 'gender', invariance: 'strict' },
        signal,
      )
    case 'sem':
      return structuralReport(
        rows,
        {
          factors,
          estimator: 'MLR',
          missing: 'listwise',
          equations: [
            { outcome: 'F1', predictors: ['E4'] },
            { outcome: 'F2', predictors: ['F1'] },
            { outcome: 'E2', predictors: ['F2', 'E4'] },
          ],
        },
        signal,
      )
    case 'semBootstrap':
      return structuralReport(
        rows,
        {
          estimator: 'ML',
          missing: 'listwise',
          B,
          seed: 2026,
          equations: [
            { outcome: 'Attention', predictors: ['Speed'] },
            { outcome: 'Memory', predictors: ['Attention', 'Speed'] },
          ],
        },
        signal,
      )
    default:
      throw Error('未知任务')
  }
}
