import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { adjustments } from '../../../lib/calculates/analysisOptions'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const demographicsTool = analysis(
  Funcs.DEMOGRAPHICS,
  methods.DEMOGRAPHICS,
  '按各分组变量分别比较多个因变量。两组和多组分别用 t 检验和方差分析（welch 不等方差，standard 等方差），或用 rank 做 Mann–Whitney U 和 Kruskal–Wallis H 检验。postHoc 对三组及以上做两两比较。总体检验统一校正，事后比较按组合分别校正。',
  z.strictObject({
    groups: z.array(column).min(1),
    outcomes: z.array(column).min(1),
    method: z.enum(['welch', 'standard', 'rank']).default('welch'),
    correction: z.enum(['none', ...adjustments]).default('holm'),
    postHoc: z.boolean().default(false),
  }),
  (values) => ({ values, numeric: values.outcomes, groups: values.groups }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/runDemographics')).runDemographics(rows, values, signal),
)
