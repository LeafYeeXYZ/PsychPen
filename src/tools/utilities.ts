import { alternatives } from 'psychpen/tests'
import { z } from 'zod'

import { distributions } from '../lib/calculates/distributionOptions'
import { tx } from '../lib/locale'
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

const probability = z.number().min(0).max(1)
const df = z.number().min(1).max(100000)
const location = z.number().min(-100000).max(100000)
const scale = z.number().min(0.0001).max(100000)
const playback = {
  seed: z.int().min(0).max(2147483647).optional(),
  samples: z.int().min(1).max(1000).optional(),
  speed: z.int().min(1).max(100).optional(),
  running: z.boolean().optional(),
  reset: z.boolean().optional(),
}
export const exploreDistribution = defineTool(
  Funcs.DISTRIBUTION_PROBABILITY,
  '概率分布图',
  '无需数据。指定分布参数与概率区域，左尾和右尾用 value，区间内外用 lower 和 upper，或只给目标 probability 反求端点（双端点等尾）。离散分布用整数端点，单尾和区间内含端点，区间外不含。返回实际概率。',
  z.strictObject({
    distribution: z
      .discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('normal'), mean: z.number(), sd: z.number().positive() }),
        z.strictObject({ kind: z.enum(['t', 'chi']), df }),
        z.strictObject({ kind: z.literal('f'), df1: df, df2: df }),
        z.strictObject({ kind: z.literal('poisson'), lambda: z.number().min(0).max(100000) }),
        z.strictObject({
          kind: z.literal('binomial'),
          trials: z.int().min(0).max(100000),
          prob: probability,
        }),
      ])
      .meta({ type: 'object' }),
    query: z
      .union([
        z.strictObject({ region: z.enum(['left', 'right']), value: z.number() }),
        z.strictObject({
          region: z.enum(['inside', 'outside']),
          lower: z.number(),
          upper: z.number(),
        }),
        z.strictObject({ region: z.enum(['left', 'right', 'inside', 'outside']), probability }),
      ])
      .meta({ type: 'object' }),
  }),
)

export const samplingTool = defineTool(
  Funcs.SAMPLING_SIMULATION,
  '抽样与覆盖率演示',
  '无需数据。clt 为中心极限定理，任选正态、均匀、指数或二项总体。confidence 为区间覆盖率，仅选正态均值（n≥2）或比例。n 为每次样本量，repetitions 为目标次数，samples 立即追加次数并暂停，speed 为每半秒次数，running 控制播放。相同参数和种子 reset 可重放。',
  z.strictObject({
    demo: z.enum(['clt', 'confidence']),
    population: z
      .discriminatedUnion('kind', [
        z.strictObject({ kind: z.literal('normal'), mean: location, std: scale }),
        z.strictObject({ kind: z.literal('uniform'), min: location, max: location }),
        z.strictObject({ kind: z.literal('exponential'), rate: scale }),
        z.strictObject({
          kind: z.literal('binomial'),
          trials: z.int().min(1).max(100),
          p: probability,
        }),
        z.strictObject({ kind: z.literal('proportion'), p: probability }),
      ])
      .meta({ type: 'object' })
      .optional(),
    n: z.int().min(1).max(1000).optional(),
    confidence: z.number().min(0.01).max(0.9999).optional(),
    repetitions: z.int().min(1).max(100000).optional(),
    ...playback,
  }),
)

export const hypothesisTool = defineTool(
  Funcs.HYPOTHESIS,
  '假设检验与检验力',
  '无需数据。按单样本、配对或等组独立样本 t 检验演示，number 是样本量、配对数或每组人数，effect 为 d，one 按右尾计算，observed 为有符号的 t 值。可选零假设或备择假设下抽样，samples 为追加次数，speed 为每半秒次数，running 控制播放，reset 重放。',
  z.strictObject({
    kind: z.enum(['one', 'paired', 'independent']).optional(),
    number: z.int().min(2).max(1000000).optional(),
    effect: z.number().min(0).max(100).optional(),
    alpha: z.number().min(0.000001).max(0.999999).optional(),
    alternative: z.enum(['one', 'two']).optional(),
    observed: z.number().optional(),
    source: z.enum(['null', 'alternative']).optional(),
    ...playback,
  }),
)

export const showDistribution = defineTool(
  Funcs.SHOW_DISTRIBUTION,
  '正态分布与 t 分布动态演示',
  '新演示默认播放。默认均值 0、标准差 2，仅 t 演示可设 df（默认 30）及 display（t 值或样本均值）。samples 立即追加抽样并暂停，running 控制播放，speed 为每半秒抽样次数。reset 或改变种子、总体参数会清空旧样本。',
  z.strictObject({
    distribution: z.enum(['normal', 't']),
    mean: location.optional(),
    std: scale.optional(),
    df: z.number().int().min(1).max(10000).optional(),
    display: z.enum(['t', 'mean']).optional(),
    ...playback,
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

const alpha = z.number().gt(0).lt(1).default(0.05)
const n = z.int().min(2)
const sd = z.number().nonnegative()
const r = z.number().min(-1).max(1)
const sample = z.strictObject({ n, mean: z.number(), sd })
const known = z.strictObject({
  n: z.int().positive(),
  mean: z.number(),
  sigma: z.number().positive(),
})
const test = { mu: z.number().default(0), alternative: z.enum(alternatives).default('two.sided') }
const pairedSpread = z.union(
  [z.strictObject({ sdDiff: sd }), z.strictObject({ sdA: sd, sdB: sd, r })],
  {
    error: () =>
      tx(
        '请提供差值标准差，或两次测量的标准差和相关系数。',
        'Provide the SD of differences or both SDs and their correlation.',
      ),
  },
)
const summary = z
  .discriminatedUnion('method', [
    z.strictObject({ method: z.literal('oneT'), ...sample.shape, ...test }),
    z.strictObject({ method: z.enum(['independentT', 'welchT']), a: sample, b: sample, ...test }),
    z.strictObject({
      method: z.literal('pairedT'),
      n,
      meanDiff: z.number(),
      spread: pairedSpread,
      ...test,
    }),
    z.strictObject({ method: z.literal('oneZ'), ...known.shape, ...test }),
    z.strictObject({ method: z.literal('independentZ'), a: known, b: known, ...test }),
    z.strictObject({ method: z.enum(['anova', 'welchAnova']), groups: z.array(sample).min(2) }),
    z.strictObject({ method: z.literal('pearson'), n: z.int().min(3), r }),
    z.strictObject({ method: z.literal('mean'), ...sample.shape }),
    z.strictObject({
      method: z.literal('difference'),
      a: sample,
      b: sample,
      pooled: z.boolean().default(false),
    }),
    z.strictObject({ method: z.enum(['variance', 'sd']), n, sd }),
    z.strictObject({
      method: z.literal('proportion'),
      n: z.int().positive(),
      successes: z.int().nonnegative(),
    }),
  ])
  .meta({ type: 'object' })
  .transform((input) => {
    if (input.method !== 'pairedT') return input
    const { spread, ...pair } = input
    return { ...pair, ...spread }
  })

export const summaryTool = defineTool(
  Funcs.SUMMARY,
  '汇总数据分析',
  '直接用汇总值做检验或求区间，无需导入数据。sd 是样本标准差，sigma 是已知总体标准差，差值为 A − B。配对的 spread 只填 sdDiff，或同时给 sdA、sdB 和配对相关 r。independentT 合并方差，difference 默认 Welch 区间。proportion 给成功数和总人数。',
  z.strictObject({ input: summary, alpha }),
)

const effect = z
  .discriminatedUnion('kind', [
    z.strictObject({ kind: z.enum(['one', 'paired']), n, difference: z.number(), sd }),
    z.strictObject({
      kind: z.literal('independent'),
      nA: n,
      nB: n,
      difference: z.number(),
      sdA: sd,
      sdB: sd,
    }),
    z.strictObject({
      kind: z.enum(['anova', 'regression']),
      fStatistic: z.number().nonnegative(),
      df1: z.int().positive(),
      df2: z.int().positive(),
      n,
    }),
    z.strictObject({ kind: z.literal('correlation'), r, n: z.int().min(3) }),
    z.strictObject({
      kind: z.literal('convert'),
      from: z.enum(['d', 'r', 'eta2', 'f', 'f2']),
      value: z.number(),
      nA: n.optional(),
      nB: n.optional(),
    }),
  ])
  .meta({ type: 'object' })

export const effectsTool = defineTool(
  Funcs.EFFECTS,
  '效应量计算器',
  '从汇总值计算效应量和区间。one 填均值减参照值与样本 SD，paired 填差值均值和差值 SD，independent 填 A − B 和各组 SD，B 为对照。anova 和 regression 填 F、自由度及总人数。convert 只换算点估计，d 与点二列 r 互转须给 nA、nB。',
  z.strictObject({ input: effect, alpha }),
)

export const utilityTools = [
  convertStatistic,
  exploreDistribution,
  samplingTool,
  hypothesisTool,
  showDistribution,
  powerTool,
  summaryTool,
  effectsTool,
]
