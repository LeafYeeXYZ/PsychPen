import { tx, type Translate } from '../locale.ts'
import { adjustmentLabels } from './analysisOptions.ts'
export { adjustPValues as adjust, type Correction } from 'psychpen/distributions'
export const correlationCorrections = (tr: Translate = tx) => ({
  none: tr('不校正', 'Unadjusted'),
  ...adjustmentLabels,
})
