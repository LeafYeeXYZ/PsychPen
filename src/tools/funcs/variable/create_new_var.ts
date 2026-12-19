import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const create_new_var_type = z.strictObject({
  variable_name: z.string().trim().min(1).describe('新变量名，不能与现有变量或子变量重名'),
  calc_expression: z.string().trim().min(1).describe('计算表达式，结果须为数值、文本或 undefined'),
})

export const create_new_var = defineTool(
  Funcs.CREATE_NEW_VAR,
  '生成新变量',
  '在筛选前的全部行生成一列固定值。引用的任一变量缺失时，该行计算结果也为缺失。',
  create_new_var_type,
)
