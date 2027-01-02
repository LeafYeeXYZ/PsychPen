import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import type { ClusteringOptions } from '../../../lib/calculates/clusteringReport'
import { seedSchema, seedValueSchema } from '../../../lib/calculates/seedSchema'
import { tx } from '../../../lib/locale'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

const reports = () => import('../../../lib/calculates/runMultivariate')
const clusters = z.int().min(2).max(30)
const canonicalSet = z.array(column).min(1).max(255)

export const multivariateTools = [
  analysis(
    Funcs.PCA,
    methods.PCA,
    'PCA 用连续变量提取主成分，默认相关矩阵。components 指定保留个数，省略时保留全部非零成分。若研究共同因子，用探索性因素分析。',
    z.strictObject({
      variables: z.array(column).min(2).max(256),
      matrix: z.enum(['correlation', 'covariance']).default('correlation'),
      components: z.int().min(1).max(256).optional(),
    }),
    (values) => {
      if (values.components !== undefined && values.components > values.variables.length)
        throw new Error(tx('成分数不能超过变量数', 'Choose no more components than variables.'))
      return { values, numeric: values.variables }
    },
    async (values, { rows, signal }) => (await reports()).pcaReport(rows, values, signal),
  ),
  analysis(
    Funcs.CLUSTERING,
    methods.CLUSTERING,
    '按连续变量聚类，默认标准化。K-means 的 starts 为随机起点数，compareTo 为比较的最大类别数，须不小于 clusters。层次聚类可设距离 metric 和联结 linkage，默认 Ward 和欧氏距离。曼哈顿距离默认平均联结，不支持 Ward。若需潜在剖面和后验概率，用 latent_profile。',
    z.strictObject({
      variables: z.array(column).min(2),
      method: z.enum(['kmeans', 'hierarchical']).default('kmeans'),
      clusters: clusters.default(2),
      scale: z.enum(['z', 'raw']).default('z'),
      starts: z.int().min(1).max(100).optional(),
      compareTo: clusters.optional(),
      seed: seedValueSchema.optional().describe('K-means 随机种子，默认本地日期 YYYYMMDD'),
      metric: z.enum(['euclidean', 'manhattan']).optional(),
      linkage: z.enum(['ward', 'average', 'single', 'complete']).optional(),
    }),
    (input): { values: ClusteringOptions; numeric: string[] } => {
      const numeric = input.variables
      if (input.method === 'hierarchical') {
        if (input.starts !== undefined || input.seed !== undefined || input.compareTo !== undefined)
          throw new Error(
            tx(
              '起点数、种子和比较上限仅用于 K-means',
              'Starts, seed and comparison limit apply only to K-means.',
            ),
          )
        const metric = input.metric ?? 'euclidean'
        const linkage = input.linkage ?? (metric === 'manhattan' ? 'average' : 'ward')
        if (metric === 'manhattan' && linkage === 'ward')
          throw new Error(
            tx('Ward 联结仅支持欧氏距离', 'Ward linkage requires Euclidean distance.'),
          )
        return { values: { ...input, metric, linkage }, numeric }
      }
      if (input.metric || input.linkage)
        throw new Error(
          tx(
            '距离和联结选项仅用于层次聚类',
            'Distance and linkage options apply only to hierarchical clustering.',
          ),
        )
      if (input.compareTo !== undefined && input.compareTo < input.clusters)
        throw new Error(
          tx(
            '比较上限须不小于所选组数',
            'The comparison limit must include the selected cluster count.',
          ),
        )
      return {
        values: { ...input, starts: input.starts ?? 10, seed: seedSchema.parse(input.seed) },
        numeric,
      }
    },
    async (values, { rows, signal }) => (await reports()).clusteringReport(rows, values, signal),
  ),
  analysis(
    Funcs.DISCRIMINANT,
    methods.DISCRIMINANT,
    '根据连续变量预测已知组别 group，lda 为线性、qda 为二次判别。先验概率默认按训练样本比例估计。以分层交叉验证评价预测表现，folds 不超过最小组人数。可在结果页保存折外预测类别和概率。',
    z.strictObject({
      variables: z.array(column).min(1).max(100),
      group: column,
      method: z.enum(['lda', 'qda']).default('lda'),
      prior: z.enum(['empirical', 'equal']).default('empirical'),
      folds: z.int().min(2).max(20).optional(),
      seed: seedSchema,
    }),
    (values) => ({ values, numeric: values.variables, group: values.group }),
    async (values, { rows, cols, signal }) =>
      (await reports()).discriminantReport(rows, values, signal, cols),
  ),
  analysis(
    Funcs.CCA,
    methods.CCA,
    'CCA 分析两组互不重复的连续变量 x 和 y 的典型相关，两组共不超过 256 列。',
    z.strictObject({ x: canonicalSet, y: canonicalSet }),
    (values) => {
      const numeric = [...values.x, ...values.y]
      if (numeric.length > 256)
        throw new Error(
          tx('两组变量合计最多 256 列', 'Choose up to 256 variables across both sets.'),
        )
      return { values, numeric }
    },
    async (values, { rows, signal }) => (await reports()).ccaReport(rows, values, signal),
  ),
]
