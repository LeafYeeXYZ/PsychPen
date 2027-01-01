import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { seedSchema } from '../../../lib/calculates/seedSchema'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

const shared = {
  y: column,
  group: column.optional(),
  reference: column.optional(),
  method: z.enum(['REML', 'ML']).default('REML'),
}
const many = z.array(column).max(30).optional()
export const clusterTools = [
  analysis(
    Funcs.MULTILEVEL_MODEL,
    methods.MULTILEVEL_MODEL,
    '连续因变量 y，按 cluster 聚类。只填二者拟合零模型。within 为一层数值预测，between 为二层数值预测，group 为二层分类变量。二层变量在同一 cluster 内须恒定。默认 decompose 分解组内偏差及组均值。slope 指定一个 within 变量。跨层交互同时给 interaction（一层）和 moderator（二层或 group）。',
    z.strictObject({
      ...shared,
      cluster: column,
      within: many,
      between: many,
      center: z.enum(['raw', 'grand', 'decompose']).default('decompose'),
      slope: column.optional(),
      interaction: column.optional(),
      moderator: column.optional(),
    }),
    (v) => ({
      values: v,
      numeric: [v.y, ...(v.within ?? []), ...(v.between ?? [])],
      groups: v.group ? [v.cluster, v.group] : [v.cluster],
    }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/mixed')).multilevelReport(rows, v, signal),
  ),
  analysis(
    Funcs.LINEAR_MIXED_MODEL,
    methods.LINEAR_MIXED_MODEL,
    '长表。subject 是被试 ID，time 是数值时间，y 是连续因变量。group 若指定须在被试内恒定，默认含交互。random 为 slope 时加连续时间随机斜率。ar1 需要被试内不重复的整数时间。',
    z.strictObject({
      ...shared,
      subject: column,
      time: column,
      timeMode: z.enum(['linear', 'factor']).default('linear'),
      random: z.enum(['intercept', 'slope']).default('intercept'),
      residual: z.enum(['independent', 'ar1']).default('independent'),
      controls: many,
      interaction: z.boolean().default(true),
    }),
    (v) => ({
      values: v,
      numeric: [v.y, v.time, ...(v.controls ?? [])],
      groups: v.group ? [v.subject, v.group] : [v.subject],
    }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/mixed')).longitudinalReport(rows, v, signal),
  ),
  analysis(
    Funcs.LATENT_PROFILE,
    methods.LATENT_PROFILE,
    '对 2 至 30 个连续指标做潜在剖面，比较 1 至 maxClasses 类的局部独立高斯混合。默认展示 BIC 最低解，selected 可指定。variance 控制同一指标在各类间的方差。逐行分类和后验概率仅供用户在页面下载。默认 CSV 按筛选后行号匹配，Excel 可按唯一 ID 对齐。',
    z.strictObject({
      variables: z.array(column).min(2).max(30),
      maxClasses: z.int().min(1).max(8).default(4),
      selected: z.int().min(1).max(8).optional(),
      starts: z.int().min(2).max(100).default(20),
      seed: seedSchema,
      variance: z.enum(['equal', 'varying']).default('equal'),
      scale: z.enum(['z', 'raw']).default('z'),
    }),
    (v) => ({ values: v, numeric: v.variables }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/runProfiles')).profileReport(rows, v, signal),
  ),
]
