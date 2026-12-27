import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import {
  adjustments,
  cfaEstimators,
  extractionKeys,
  invarianceLevels,
  rotationKeys,
} from '../../../lib/calculates/analysisOptions'
import { alternatives } from '../../../lib/statistics/ttest/inference'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

const correction = z.enum(adjustments).default('holm')
const alternative = z.enum(alternatives).default('two.sided')
const count = column.optional().describe('仅汇总表指定频数列，每行一条记录时省略')
const controls = z.array(column).optional().describe('数值型协变量，分类控制变量应先做虚拟编码')
const seed = z.number().int().min(0).max(2147483647).default(2026)
const categorical = () => import('../../../lib/calculates/categoricalReports')
const ranks = () => import('../../../lib/calculates/rankReports')
const anova = () => import('../../../lib/calculates/factorialReport')
const regression = () => import('../../../lib/calculates/regressionReports')
const independent = { value: column, group: column }
function byGroup<T extends { value: string; group: string }>(values: T) {
  return { values, numeric: [values.value], group: values.group }
}
function byVariables<T extends { variables: string[] }>(values: T) {
  return { values, numeric: values.variables }
}

export const additionalTools = [
  analysis(
    Funcs.FREQUENCY,
    methods.FREQUENCY,
    '分类变量的频数和百分比。uniform 检验等比例，custom 使用每个类别的正权重，未出现的类别也可指定。',
    z.strictObject({
      variable: column,
      kind: z.enum(['frequency', 'uniform', 'custom']).default('frequency'),
      expected: z
        .array(z.strictObject({ category: column, weight: z.number().positive() }))
        .optional(),
      count,
    }),
    (values) => ({ values, numeric: values.count ? [values.count] : [], group: values.variable }),
    async (values, { rows }) => (await categorical()).frequencyReport(rows, values),
  ),
  analysis(
    Funcs.CROSS_TAB,
    methods.CROSS_TAB,
    '两个分类变量，输出期望频数、效应量，2×2 表附 Fisher 精确检验。',
    z.strictObject({ row: column, column, count }),
    (values) => ({
      values,
      numeric: values.count ? [values.count] : [],
      groups: [values.row, values.column],
    }),
    async (values, { rows }) => (await categorical()).crossReport(rows, values),
  ),
  analysis(
    Funcs.SPEARMAN,
    methods.SPEARMAN,
    '至少两个按等级编码的数值列，按完整记录计算相关矩阵与双侧检验。',
    z.strictObject({
      variables: z.array(column).min(2),
      correction: z.enum(['none', ...adjustments]).optional(),
    }),
    (values) => ({ values, numeric: values.variables }),
    async (values, { rows }) => (await categorical()).spearmanReport(rows, values),
  ),
  analysis(
    Funcs.MANN_WHITNEY,
    methods.MANN_WHITNEY,
    '两独立样本，按组别升序确定第一组。单尾方向须明确。',
    z.strictObject({ ...independent, alternative }),
    byGroup,
    async (values, { rows, signal }) => (await ranks()).rankReport(rows, values, 'mann', signal),
  ),
  analysis(
    Funcs.WILCOXON,
    methods.WILCOXON,
    '两列配对测量，差值为第一列减第二列。',
    z.strictObject({ variables: z.array(column).length(2), alternative }),
    byVariables,
    async (values, { rows, signal }) =>
      (await ranks()).rankReport(rows, values, 'wilcoxon', signal),
  ),
  analysis(
    Funcs.KRUSKAL_WALLIS,
    methods.KRUSKAL_WALLIS,
    '至少三组独立样本，附秩和检验两两比较。',
    z.strictObject({ ...independent, correction }),
    byGroup,
    async (values, { rows, signal }) => (await ranks()).rankReport(rows, values, 'kruskal', signal),
  ),
  analysis(
    Funcs.FRIEDMAN,
    methods.FRIEDMAN,
    '按顺序选择至少三列配对测量，附符号秩检验两两比较。',
    z.strictObject({ variables: z.array(column).min(3), correction }),
    byVariables,
    async (values, { rows, signal }) =>
      (await ranks()).rankReport(rows, values, 'friedman', signal),
  ),
  analysis(
    Funcs.TWO_WAY_ANOVA,
    methods.TWO_WAY_ANOVA,
    '两个组间因素，一个数值因变量。III 型平方和，附简单效应和交互图。',
    z.strictObject({ factorA: column, factorB: column, value: column, correction }),
    (values) => ({ values, numeric: [values.value], groups: [values.factorA, values.factorB] }),
    async (values, { rows, signal }) => (await anova()).factorialReport(rows, values, signal),
  ),
  analysis(
    Funcs.MIXED_ANOVA,
    methods.MIXED_ANOVA,
    '组别 × 时间。每行一名被试，variables 按测量顺序排列。',
    z.strictObject({ group: column, variables: z.array(column).min(2), correction }),
    (values) => ({ values, numeric: values.variables, group: values.group }),
    async (values, { rows, signal }) => (await anova()).factorialReport(rows, values, signal),
  ),
  analysis(
    Funcs.BLOCK_REGRESSION,
    methods.BLOCK_REGRESSION,
    '分层回归。每个区块仅列出该步新加入的自变量，按顺序累积进入。',
    z.strictObject({ blocks: z.array(z.array(column).min(1)).min(1), y: column }),
    (values) => ({ values, numeric: [...values.blocks.flat(), values.y] }),
    async (values, { rows }) => (await regression()).blockReport(rows, values),
  ),
  analysis(
    Funcs.MODERATION,
    methods.MODERATION,
    '自动中心化连续的 x、w，检验交互项并计算简单斜率。分类 w 可指定参照组。',
    z.strictObject({
      x: column,
      w: column,
      y: column,
      kind: z.enum(['continuous', 'categorical']),
      reference: column.optional(),
      controls,
    }),
    (values) => ({
      values,
      numeric: [
        values.x,
        values.y,
        ...(values.controls ?? []),
        ...(values.kind === 'continuous' ? [values.w] : []),
      ],
      group: values.kind === 'categorical' ? values.w : undefined,
    }),
    async (values, { rows }) => (await regression()).moderationReport(rows, values),
  ),
  analysis(
    Funcs.MULTIPLE_MEDIATION,
    methods.MULTIPLE_MEDIATION,
    '含控制变量、分组差异的中介模型，支持一个或多个中介。parallel 并行，serial 按 mediators 的顺序构建链式路径。首次联网加载 lavaan。',
    z.strictObject({
      x: column,
      y: column,
      mediators: z.array(column).min(1),
      model: z.enum(['parallel', 'serial']),
      controls,
      group: column.optional(),
      B: z.number().int().min(100).max(100000).default(5000),
      seed,
    }),
    (values) => ({
      values,
      numeric: [values.x, values.y, ...values.mediators, ...(values.controls ?? [])],
      group: values.group,
    }),
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/multipleMediation')).multipleMediationReport(
        rows,
        values,
        signal,
      ),
  ),
  analysis(
    Funcs.EFA,
    methods.EFA,
    '量表探索结构。ordinal 指有序题，factors 省略时按平行分析决定，compare 另列候选因子数。首次联网加载 psych。',
    z.strictObject({
      variables: z.array(column).min(3),
      ordinal: z.boolean().default(false),
      factors: z.number().int().positive().optional(),
      compare: z.array(z.number().int().positive()).optional(),
      extraction: z.enum(extractionKeys).default('minres'),
      rotation: z.enum(rotationKeys).default('geominQ'),
      iterations: z.number().int().min(10).max(1000).default(100),
      seed,
    }),
    byVariables,
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/efaReport')).efaReport(rows, values, signal),
  ),
  analysis(
    Funcs.CFA,
    methods.CFA,
    '按题目归属拟合测量模型。compare 比较单因子，group 开启测量等价性。WLSMV 用于有序题，只支持 listwise，含二分类题时不能单独检验 metric。首用联网加载 lavaan，有序题多组另需 semTools。',
    z.strictObject({
      factors: z.array(z.strictObject({ name: column, items: z.array(column).min(2) })).min(1),
      estimator: z.enum(cfaEstimators).default('MLR'),
      missing: z.enum(['listwise', 'fiml']).default('listwise'),
      compare: z.boolean().default(false),
      group: column.optional(),
      invariance: z.enum(invarianceLevels).default('strict'),
    }),
    (values) => ({
      values,
      numeric: values.factors.flatMap((item) => item.items),
      group: values.group,
    }),
    async (values, { rows, signal }) =>
      (await import('../../../lib/calculates/cfaReport')).cfaReport(rows, values, signal),
  ),
]
