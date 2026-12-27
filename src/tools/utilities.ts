import { z } from 'zod'

import { distributions } from '../lib/calculates/distributionOptions'
import { defineTool } from './defineTool'
import { Funcs } from './enum'

export const convertStatistic = defineTool(
  Funcs.CONVERT_STATISTIC,
  '统计量与 P 值互转',
  '在工具页换算。z 标准正态左尾，t、f、chi 右尾，t2、f2 双尾。from 为输入量类型。除 z 外须给 df1，F 另给 df2（分母自由度）。',
  z.strictObject({
    distribution: z.enum(distributions.map((item) => item.id)),
    from: z.enum(['statistic', 'p']),
    value: z.number(),
    df1: z.number().min(1).optional(),
    df2: z.number().min(1).optional(),
  }),
)

export const showDistribution = defineTool(
  Funcs.SHOW_DISTRIBUTION,
  '正态分布与 t 分布动态演示',
  '新演示默认播放。默认均值 0、标准差 2，仅 t 演示可设 df（默认 30）及 display（t 值或样本均值）。samples 立即追加抽样并暂停，running 控制播放，speed 为每半秒抽样次数。reset 或改变总体参数会清空旧样本。',
  z.strictObject({
    distribution: z.enum(['normal', 't']),
    mean: z.number().optional(),
    std: z.number().min(0.0001).optional(),
    df: z.number().int().min(1).max(10000).optional(),
    display: z.enum(['t', 'mean']).optional(),
    samples: z.number().int().min(1).max(1000).optional(),
    speed: z.number().int().min(1).max(100).optional(),
    running: z.boolean().optional(),
    reset: z.boolean().optional(),
  }),
)

export const powerTool = defineTool(
  Funcs.POWER,
  '检验力与样本量',
  '无需数据。size 求有效人数，sensitivity 求效应量，power 求检验力。effect 是正值 d、|ρ|、f 或回归增量 f²，需给出依据。等组设计 number 为每组人数，loss 为百分数。',
  z.strictObject({
    kind: z.enum(['independent', 'paired', 'one', 'correlation', 'anova', 'regression']),
    mode: z.enum(['size', 'sensitivity', 'power']),
    alpha: z.number().gt(0).lt(1).default(0.05),
    target: z.number().gt(0).lt(1).optional(),
    effect: z.number().positive().optional(),
    number: z.int().min(2).optional(),
    groups: z.int().min(2).optional(),
    predictors: z.int().positive().optional(),
    tested: z.int().positive().optional(),
    alternative: z.enum(['two', 'one']).default('two'),
    loss: z.number().min(0).lt(100).optional(),
  }),
)
export const utilityTools = [convertStatistic, showDistribution, powerTool]
