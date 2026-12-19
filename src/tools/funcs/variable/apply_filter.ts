import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const apply_filter_type = z.strictObject({
  filter_expression: z.string().trim().describe('保留条件，空字符串表示清除筛选'),
})

export const apply_filter = defineTool(
  Funcs.APPLY_FILTER,
  '设置数据筛选规则',
  '替换当前筛选条件。对完整数据求值，表达式为真时保留该行，引用的任一变量缺失时排除该行。',
  apply_filter_type,
)
