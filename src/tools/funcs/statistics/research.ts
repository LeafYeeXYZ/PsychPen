import { z } from 'zod'

import { STATISTICS_SUB_PAGES_LABELS as methods } from '../../../hooks/useNav'
import { adjustments } from '../../../lib/calculates/analysisOptions'
import { Funcs } from '../../enum'
import { analysis, column } from './analysis'

const many = z.array(column).min(1)
const atLeastTwo = z.array(column).min(2)
const correction = z.enum(adjustments).default('holm')
export const researchTools = [
  analysis(
    Funcs.WELCH_ANOVA,
    methods.WELCH_ANOVA,
    '选择一个数值因变量和一个分组变量。报告 Welch 总体检验与 Games–Howell 两两比较。',
    z.strictObject({ value: column, group: column }),
    (v) => ({ values: v, numeric: [v.value], groups: [v.group] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/robustAnova')).welchAnalysis(rows, v, signal),
  ),
  analysis(
    Funcs.ANCOVA,
    methods.ANCOVA,
    '选择因变量、组别和数值协变量。先看组别与协变量交互检验，再解释调整后均值。',
    z.strictObject({ value: column, group: column, controls: many, correction }),
    (v) => ({ values: v, numeric: [v.value, ...v.controls], groups: [v.group] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/generalLinear')).ancovaReport(rows, v, signal),
  ),
  analysis(
    Funcs.MANOVA,
    methods.MANOVA,
    '多个因变量联合检验，加入协变量时拟合 MANCOVA。',
    z.strictObject({ variables: atLeastTwo, group: column, controls: many.optional() }),
    (v) => ({ values: v, numeric: [...v.variables, ...(v.controls ?? [])], groups: [v.group] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/generalLinear')).manovaReport(rows, v, signal),
  ),
  analysis(
    Funcs.SHAPIRO,
    methods.SHAPIRO,
    '按组仅选一列，逐列时可多选。每组须有 3 至 5000 个有效值。',
    z.strictObject({ variables: many, group: column.optional() }),
    (v) => ({ values: v, numeric: v.variables, groups: v.group ? [v.group] : [] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/associations')).shapiroReport(rows, v, signal),
  ),
  analysis(
    Funcs.PARTIAL_CORRELATION,
    methods.PARTIAL_CORRELATION,
    '选择至少两个相关变量及一组独立的数值控制变量。',
    z.strictObject({ variables: atLeastTwo, controls: many, correction }),
    (v) => ({ values: v, numeric: [...v.variables, ...v.controls], groups: [] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/associations')).partialAnalysis(rows, v, signal),
  ),
  analysis(
    Funcs.CORRELATION_DIFFERENCE,
    methods.CORRELATION_DIFFERENCE,
    '选择两个数值变量和一个两组分类变量，比较独立组的相关系数。',
    z.strictObject({ x: column, y: column, group: column }),
    (v) => ({ values: v, numeric: [v.x, v.y], groups: [v.group] }),
    async (v, { rows }) =>
      (await import('../../../lib/calculates/associations')).compareCorrelations(rows, v),
  ),
  analysis(
    Funcs.MCNEMAR,
    methods.MCNEMAR,
    '两列为同一批对象的二分类观测，编码需一致。',
    z.strictObject({ variables: z.array(column).length(2) }),
    (v) => ({ values: v, numeric: [], groups: v.variables }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/associations')).mcnemarReport(rows, v, signal),
  ),
  analysis(
    Funcs.KAPPA,
    methods.KAPPA,
    '选择两个分类评分列，加权需有序数值编码。',
    z.strictObject({
      variables: z.array(column).length(2),
      weight: z.enum(['none', 'linear', 'quadratic']).default('none'),
    }),
    (v) => ({ values: v, numeric: [], groups: v.variables }),
    async (v, { rows }) =>
      (await import('../../../lib/calculates/measurement')).kappaReport(rows, v),
  ),
  analysis(
    Funcs.ICC,
    methods.ICC,
    '选择两列或更多数值评分记录，每行一名对象。',
    z.strictObject({ variables: atLeastTwo }),
    (v) => ({ values: v, numeric: v.variables, groups: [] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/measurement')).iccReport(rows, v, signal),
  ),
  analysis(
    Funcs.ITEM_ANALYSIS,
    methods.ITEM_ANALYSIS,
    '一次选择一个分量表，指定计分上下限和未处理的反向题。反向仅对本报告生效。',
    z.strictObject({
      variables: atLeastTwo,
      lower: z.number(),
      upper: z.number(),
      reverse: z.array(column).optional(),
    }),
    (v) => ({ values: v, numeric: v.variables, groups: [] }),
    async (v, { rows }) =>
      (await import('../../../lib/calculates/measurement')).itemReport(rows, v),
  ),
  analysis(
    Funcs.LOGISTIC,
    methods.LOGISTIC,
    '选择分类结果和预测变量。二元模型须核对目标事件 event。有序结果按数字升序，多项以首个有效组为参照。',
    z.strictObject({
      y: column,
      x: many.optional(),
      factor: column.optional(),
      reference: column.optional(),
      event: column.optional(),
      kind: z.enum(['binary', 'ordinal', 'multinomial']).default('binary'),
    }),
    (v) => ({ values: v, numeric: v.x ?? [], groups: v.factor ? [v.y, v.factor] : [v.y] }),
    async (v, { rows, signal }) =>
      (await import('../../../lib/calculates/logistic')).logisticReport(rows, v, signal),
  ),
  analysis(
    Funcs.ROC,
    methods.ROC,
    '选择二分类结果和数值分数，指定目标事件、阳性方向和可选阈值。',
    z.strictObject({
      y: column,
      score: column,
      event: column.optional(),
      direction: z.enum(['high', 'low']).default('high'),
      cutoff: z.number().optional(),
    }),
    (v) => ({ values: v, numeric: [v.score], groups: [v.y] }),
    async (v, { rows }) => (await import('../../../lib/calculates/roc')).rocReport(rows, v),
  ),
]
