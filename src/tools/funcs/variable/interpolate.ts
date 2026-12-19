import { z } from 'zod'

import { ALL_VARS_IDENTIFIER, ALLOWED_INTERPOLATION_METHODS } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const clear_interpolate_type = z.strictObject({
  variable_names: z
    .array(z.string().min(1))
    .min(1)
    .describe(
      `数值型源变量名，不含子变量。全部请单独传入 ${ALL_VARS_IDENTIFIER}，自动排除参考变量`,
    ),
})

const define_interpolate_type = clear_interpolate_type.extend({
  method: z.enum(ALLOWED_INTERPOLATION_METHODS),
  reference_variable: z
    .string()
    .min(1)
    .optional()
    .describe('仅最临近点或拉格朗日插值需要另一数值型源变量作参考'),
})

export const define_interpolate = defineTool(
  Funcs.DEFINE_INTERPOLATE,
  '设置插值方法',
  '设置所选变量的缺失值插值方法。插值使用筛选前的数据。',
  define_interpolate_type,
)

export const clear_interpolate = defineTool(
  Funcs.CLEAR_INTERPOLATE,
  '清除插值方法',
  '移除所选变量的插值方法和参考变量，保留缺失值定义。',
  clear_interpolate_type,
)
