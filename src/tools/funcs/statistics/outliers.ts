import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { outlierDefaults, outlierMethods } from '../../../lib/calculates/outlierSettings'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

export const outliersTool = analysis(
  Funcs.OUTLIERS,
  methods.OUTLIERS,
  '逐列检查 Z 分数、四分位距和基于 MAD 的修正 Z 分数，至少两列时可按完整记录检查马氏距离。alpha 为卡方右尾概率。仅标记，不删除记录。',
  z.strictObject({
    variables: z.array(column).min(1),
    methods: z
      .array(z.enum(outlierMethods))
      .min(1)
      .default([...outlierMethods]),
    z: z.number().positive().default(outlierDefaults.z),
    iqr: z.number().positive().default(outlierDefaults.iqr),
    mad: z.number().positive().default(outlierDefaults.mad),
    alpha: z.number().gt(0).lt(1).default(outlierDefaults.alpha),
  }),
  (values) => ({ values, numeric: values.variables }),
  async (values, { rows, signal }) =>
    (await import('../../../lib/calculates/runOutliers')).runOutliers(rows, values, signal),
)
