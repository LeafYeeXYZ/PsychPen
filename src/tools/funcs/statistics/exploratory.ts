import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { extractionKeys, rotationKeys } from '../../../lib/calculates/analysisOptions'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const exploratoryTool = analysis(
  Funcs.EFA,
  methods.EFA,
  '量表探索结构。ordinal 指有序题，factors 省略时按平行分析决定，compare 另列候选因子数。',
  z.strictObject({
    variables: z.array(column).min(3),
    ordinal: z.boolean().default(false),
    factors: z.number().int().positive().optional(),
    compare: z.array(z.number().int().positive()).optional(),
    extraction: z.enum(extractionKeys).default('minres'),
    rotation: z.enum(rotationKeys).default('geominQ'),
    iterations: z.number().int().min(10).max(1000).default(100),
    seed: z.number().int().min(0).max(2147483647).default(2026),
  }),
  (values) => ({ values, numeric: values.variables }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/efaReport')).efaReport(rows, values, signal),
)
