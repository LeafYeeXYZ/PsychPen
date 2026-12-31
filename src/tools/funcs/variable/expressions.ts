import { z } from 'zod'

import { expressionSummaries } from '../../../lib/calculates/expression'
import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const syntax = `用 :::列名::: 引用当前行，字符串加引号。支持算术、比较、逻辑、三元运算、常用 Math 函数和筛选前的数值列统计量（${expressionSummaries.join('、')}）。`

export const apply_filter = defineTool(
  Funcs.APPLY_FILTER,
  '设置数据筛选规则',
  '替换当前筛选条件。对全表求值，条件为真时保留该行，引用的任一变量缺失时排除该行。',
  z.strictObject({
    filter_expression: z
      .string()
      .trim()
      .describe(`保留条件，如 :::分数::: >= mean(:::分数:::)。空字符串清除筛选。${syntax}`),
  }),
)

export const create_new_var = defineTool(
  Funcs.CREATE_NEW_VAR,
  '生成新变量',
  '在筛选前的全部行生成一列固定值。任一引用值缺失则结果缺失。13 位毫秒时间戳按文本导入，可除以 1000 转为秒。',
  z.strictObject({
    variable_name: z.string().trim().min(1).describe('新变量名，与现有变量及子变量互异'),
    calc_expression: z
      .string()
      .trim()
      .min(1)
      .describe(
        `结果须为数值、文本或 undefined，如 :::分数::: >= mean(:::分数:::) ? '高' : '低'。${syntax}`,
      ),
  }),
)
