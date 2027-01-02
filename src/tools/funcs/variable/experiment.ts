import { z } from 'zod'

import { defineTool } from '../../defineTool'
import { Funcs } from '../../enum'

const name = z.string().min(1)
const levels = z.array(z.union([z.string(), z.number()])).min(1)

export const experimentTool = defineTool(
  Funcs.PREVIEW_EXPERIMENT,
  '预览实验汇总',
  '按被试和 conditions（含区组）汇总筛选后、插值前的试次。仅预览，用户在变量页确认后才能分析汇总表。练习和作答编码用字符串，作答缺失算遗漏。未设 outcome 时不计算三率。minRT 和 maxRT 含边界。trim 按被试或被试内各条件剔除，sd 默认 3。反应时剔除不改变三率。宽表可计算条件差值 left − right，按 conditions 顺序给出原类型的水平组合。不要猜测编码、阈值或差值方向。',
  z.strictObject({
    subject: name,
    rt: name,
    conditions: z.array(name).optional(),
    practice: z.strictObject({ column: name, value: name }).optional(),
    outcome: z
      .strictObject({
        column: name,
        correct: name,
        error: name,
        omission: name.optional(),
      })
      .optional(),
    minRT: z.number().nonnegative().optional(),
    maxRT: z.number().nonnegative().optional(),
    trim: z.enum(['subject', 'cell']).optional(),
    sd: z.number().positive().optional(),
    contrasts: z
      .array(
        z.strictObject({
          left: levels,
          right: levels,
          metric: z.enum([
            'mean',
            'median',
            'sd',
            'valid',
            'accuracy',
            'errorRate',
            'omissionRate',
          ]),
        }),
      )
      .optional(),
    layout: z
      .enum(['long', 'wide'])
      .describe('长表每行一个被试与条件组合，宽表每人一行，可用于重复测量方差分析。'),
  }),
)
