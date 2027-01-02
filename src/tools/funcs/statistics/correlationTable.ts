import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { tableColumns } from '../../../lib/calculates/correlationTableOptions'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const correlationTableTool = analysis(
  Funcs.CORRELATION_TABLE,
  methods.CORRELATION_TABLE,
  '将均值、标准差和相关系数合并为一张表。对角线为 reliability 时，每个需显示信度的变量填入已知系数 coefficient，或指定同向题目 items 计算 Cronbach α。',
  z.strictObject({
    variables: z.array(column).min(2),
    method: z.enum(['pearson', 'spearman']).default('pearson'),
    missing: z.enum(['listwise', 'pairwise']).default('listwise'),
    diagonal: z.enum(['one', 'blank', 'reliability']).default('one'),
    reliability: z
      .array(
        z.strictObject({
          variable: column,
          items: z.array(column).optional(),
          coefficient: z.number().max(1).optional(),
        }),
      )
      .optional(),
    stars: z.boolean().default(true),
  }),
  (values) => ({ values, numeric: tableColumns(values) }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/runCorrelation')).correlationTableReport(
      rows,
      values,
      signal,
    ),
)
