import { z } from 'zod'

import { ALL_VARS_IDENTIFIER } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const clear_missing_value_type = z.strictObject({
  variable_names: z
    .array(z.string().min(1))
    .min(1)
    .describe(`源变量名，不含子变量。全部请单独传入 ${ALL_VARS_IDENTIFIER}`),
})

const define_missing_value_type = clear_missing_value_type.extend({
  missing_values: z
    .array(z.union([z.string().min(1), z.number()]))
    .min(1)
    .describe('要标为缺失的所有值'),
})

export const define_missing_value = defineTool(
  Funcs.DEFINE_MISSING_VALUE,
  '定义缺失值',
  '替换所选变量的缺失值定义，在插值和筛选前标记缺失。',
  define_missing_value_type,
)

export const clear_missing_value = defineTool(
  Funcs.CLEAR_MISSING_VALUE,
  '清除缺失值定义',
  '清除所选变量的自定义缺失值，恢复原始取值。',
  clear_missing_value_type,
)
