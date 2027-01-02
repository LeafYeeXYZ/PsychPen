import { z } from 'zod'

import { scaleSchema } from '../../../lib/study/scaleSchema'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const scoreScales = defineTool(
  Funcs.SCORE_SCALES,
  '量表计分',
  '按原始作答一次计分多个量表。各维度从所属量表选择题目，共用反向题与缺失规则，独立设定最低有效题数和求和或均分。量表与维度名称即得分列名。无反向题或额外缺失码时传空数组。',
  z.strictObject({
    scales: z
      .array(scaleSchema.omit({ english: true, itemMissing: true }))
      .min(1)
      .max(5000),
    replace: z.boolean().optional().describe('仅在用户要求修订同名量表并重算后续处理时设为 true'),
  }),
)
