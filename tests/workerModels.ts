import { cfaReport } from '../src/lib/calculates/cfaReport'
import { efaReport } from '../src/lib/calculates/efaReport'
import { longitudinalReport, multilevelReport } from '../src/lib/calculates/mixed'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'
import { structuralReport } from '../src/lib/calculates/structural'
import type { DataRow } from '../src/types'

export { activeWorkers } from '../src/lib/calculates/task'

const variables = ['动机1', '动机2', '动机3', '动机4', '效能1', '效能2', '效能3', '效能4']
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
          cluster: '被试',
          within: ['投入'],
          between: ['基础'],
          interaction: '投入',
          moderator: '基础',
          y: '表现',
        },
        signal,
      )
    case 'lmm':
      return longitudinalReport(
        rows,
        {
          subject: '被试',
          time: '时间',
          group: '组别',
          reference: '对照组',
          controls: ['投入'],
          y: '表现',
          random: 'slope',
        },
        signal,
      )
    case 'cfa':
      return cfaReport(rows, { factors, estimator: 'MLR', missing: 'listwise' }, signal)
    case 'cfaOrdinal':
      return cfaReport(
        rows,
        { factors, estimator: 'WLSMV', missing: 'listwise', group: '组别', invariance: 'strict' },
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
            { outcome: 'F1', predictors: ['支持'] },
            { outcome: 'F2', predictors: ['F1'] },
            { outcome: '投入', predictors: ['F2', '支持'] },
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
            { outcome: '动机', predictors: ['支持'] },
            { outcome: '投入', predictors: ['动机', '支持'] },
          ],
        },
        signal,
      )
    default:
      throw Error('未知任务')
  }
}
