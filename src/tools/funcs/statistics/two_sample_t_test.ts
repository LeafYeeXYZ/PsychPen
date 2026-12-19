import { z } from 'zod'

import { alternatives } from '../../../lib/statistics/ttest/inference'
import type { AIFunction } from '../../../types.ts'
import { Funcs } from '../../enum.ts'

export const two_sample_t_test_type = z.object({
  dataVar: z.string(),
  groupVar: z.string(),
  expect: z.number(),
  alternative: z.enum(alternatives),
  alpha: z.number().gt(0).lt(1),
})

export const two_sample_t_test: AIFunction = {
  name: Funcs.TWO_SAMPLE_T_TEST,
  label: "独立样本T检验 (Student's T Test)",
  tool: {
    type: 'function',
    function: {
      name: Funcs.TWO_SAMPLE_T_TEST,
      description: "你可以调用这个函数来帮助用户进行独立样本T检验 (Student's T Test)",
      parameters: {
        type: 'object',
        properties: {
          dataVar: {
            type: 'string',
            description: '数据变量的变量名 (必须是等距或等比数据)',
          },
          groupVar: {
            type: 'string',
            description: '分组变量的变量名 (类型不限, 但唯一值数必须为2)',
          },
          expect: {
            type: 'number',
            description: '检验值 (如用户没有特别要求, 请设为0)',
          },
          alternative: {
            type: 'string',
            enum: [...alternatives],
            description:
              '备择假设。默认双尾 two.sided，小于检验值用 less，大于检验值用 greater。涉及差值时先确认相减顺序。',
          },
          alpha: {
            type: 'number',
            description: '显著性水平 (如用户没有特别要求, 请设为0.05)',
          },
        },
        required: ['dataVar', 'groupVar', 'expect', 'alternative', 'alpha'],
        additionalProperties: false,
      },
      strict: true,
    },
  },
}
