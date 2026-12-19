import { z } from 'zod'

import { ALLOWED_DISCRETE_METHODS } from '../../../types'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const clear_sub_var_type = z.strictObject({
  variable_names: z.array(z.string().min(1)).min(1).describe('数值型源变量名，不能传入子变量名'),
})

const create_sub_var_type = clear_sub_var_type.extend({
  standardize: z.boolean().optional(),
  centralize: z.boolean().optional(),
  discretize: z
    .strictObject({
      method: z.enum(ALLOWED_DISCRETE_METHODS),
      groups: z.int().min(2).describe('不超过有效样本数，聚类时不超过不同取值数'),
    })
    .optional(),
})

export const create_sub_var = defineTool(
  Funcs.CREATE_SUB_VAR,
  '生成子变量',
  '至少选择标准化、中心化、离散化之一，生成「变量名_标准化」「变量名_中心化」「变量名_方法名离散」。保留其他种类的子变量，重新离散化会替换原离散列。',
  create_sub_var_type,
)

export const clear_sub_var = defineTool(
  Funcs.CLEAR_SUB_VAR,
  '清除子变量',
  '清除所选源变量的全部标准化、中心化和离散化子变量。',
  clear_sub_var_type,
)
