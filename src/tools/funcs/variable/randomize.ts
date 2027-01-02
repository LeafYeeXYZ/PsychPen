import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

export const randomize = defineTool(
  Funcs.RANDOMIZE_ROWS,
  '随机抽样与分组',
  '在筛选保留的行中抽样或随机分组。sample 新增抽取次数列，replacement 指有放回。分组新增从 1 起的组号列，equal 尽量等分，counts 给各组人数且合计须等于有效行数，ratios 给各组相对权重。可按源列 stratum 比例分层。分层和可选唯一标识 id 均用插值前原值，分层缺失排除，ID 缺失或重复报错。保留所有行和原筛选。',
  z.strictObject({
    name: z.string().min(1).describe('新列名，不能与已有列重名'),
    stratum: z.string().min(1).optional(),
    id: z.string().min(1).optional(),
    seed: z.int().min(0).max(2147483647).optional(),
    plan: z
      .discriminatedUnion('kind', [
        z.strictObject({
          kind: z.literal('sample'),
          size: z.int().min(1).max(1000000),
          replacement: z.boolean(),
        }),
        z.strictObject({ kind: z.literal('equal'), groups: z.int().min(2).max(100) }),
        z.strictObject({
          kind: z.enum(['counts', 'ratios']),
          values: z.array(z.number().positive()).min(2).max(100),
        }),
      ])
      .meta({ type: 'object' }),
  }),
)
