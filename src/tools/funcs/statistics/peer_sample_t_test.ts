import { z } from 'zod'

import { alternatives } from '../../../lib/statistics/ttest/inference'
import type { AIFunction } from '../../../types.ts'
import { Funcs } from '../../enum.ts'

export const peer_sample_t_test_type = z.object({
  variable1: z.string(),
  variable2: z.string(),
  expect: z.number(),
  alternative: z.enum(alternatives),
  alpha: z.number().gt(0).lt(1),
})

export const peer_sample_t_test: AIFunction = {
  name: Funcs.PEER_SAMPLE_T_TEST,
  label: "配对样本T检验 (Student's T Test)",
  tool: {
    type: 'function',
    function: {
      name: Funcs.PEER_SAMPLE_T_TEST,
      description: "你可以调用这个函数来帮助用户进行配对样本T检验 (Student's T Test)",
      parameters: {
        type: 'object',
        properties: {
          variable1: {
            type: 'string',
            description: '第一个配对变量的变量名 (必须是等距或等比数据)',
          },
          variable2: {
            type: 'string',
            description: '第二个配对变量的变量名 (必须是等距或等比数据)',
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
        required: ['variable1', 'variable2', 'expect', 'alternative', 'alpha'],
        additionalProperties: false,
      },
      strict: true,
    },
  },
}
