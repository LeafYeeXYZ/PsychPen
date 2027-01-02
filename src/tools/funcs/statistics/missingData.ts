import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const missingDataTool = analysis(
  Funcs.MISSING_DATA,
  methods.MISSING_DATA,
  '汇总各变量和被试的缺失率及缺失模式。所选变量均为数值时可做 Little 完全随机缺失检验。',
  z.strictObject({ variables: z.array(column).min(1), mcar: z.boolean().default(true) }),
  (values) => ({ values, numeric: [], groups: values.variables }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/runMissingData')).runMissingData(rows, values, signal),
)
