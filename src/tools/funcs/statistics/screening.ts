import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const screeningTool = analysis(
  Funcs.SCREENING,
  methods.SCREENING,
  '按问卷顺序选择原始题目。标记连续同答、低个体内标准差、缺失、注意力检测未通过、时长异常和疑似重复作答，保留全部记录。',
  z.strictObject({
    variables: z.array(column).min(2),
    minRun: z.int().min(2).optional().describe('连续同答至少几题，默认全部题目'),
    maxSD: z.number().nonnegative().optional().describe('个体内样本标准差不高于此值时标记'),
    missingPercent: z.number().positive().max(100).default(100).describe('达到此缺失百分比时标记'),
    duplicates: z.boolean().default(true),
    duration: column.optional(),
    minTime: z.number().nonnegative().optional(),
    maxTime: z.number().nonnegative().optional(),
    attention: z
      .array(
        z.strictObject({
          variable: column,
          expected: z.string().min(1).describe('指定答案的原始值'),
        }),
      )
      .optional(),
  }),
  (values) => ({
    values,
    numeric: [...values.variables, ...(values.duration ? [values.duration] : [])],
    groups: values.attention
      ?.map((check) => check.variable)
      .filter((name) => !values.variables.includes(name)),
  }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/runScreening')).runScreening(rows, values, signal),
)
