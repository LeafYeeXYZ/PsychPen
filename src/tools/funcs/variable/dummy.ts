import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const dummy_code = defineTool(
  Funcs.DUMMY_CODE,
  '虚拟编码',
  '按筛选前、插值前的源变量生成 k−1 个 0/1 列，保留缺失。重新编码会替换该变量的虚拟列，清除时仅传 variable 和 clear=true。',
  z.strictObject({
    variable: z.string().min(1).describe('分类源变量名'),
    reference: z
      .union([z.string().min(1), z.number()])
      .optional()
      .describe('参照组原值，默认首个有效类别'),
    prefix: z.string().min(1).optional().describe('列名前缀，默认沿用已设前缀或源变量名'),
    clear: z.boolean().optional(),
  }),
)
