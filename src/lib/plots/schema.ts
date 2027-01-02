import { z } from 'zod'

import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import { errorMultipliers, maxQQDots } from './options'

const name = z.string().min(1)
const error = z.literal([...errorMultipliers, 'se', 'ci']).optional()
const variables = z.array(name).min(1)
const axes = { xLabel: z.string().optional(), yLabel: z.string().optional() }
const samples = {
  variables: variables.optional(),
  groupVar: name.optional(),
  dataVar: name.optional(),
  ...axes,
}
const statistic = z.enum(['mean', 'count', 'median', 'max', 'min', 'sum']).optional()
const line = {
  ...samples,
  statistic,
  error,
  complete: z.boolean().optional(),
  smooth: z.boolean().optional(),
  label: z.boolean().optional(),
  minY: z.number().optional(),
  maxY: z.number().optional(),
}
const bars = {
  label: z.enum(['mean', 'std', 'both', 'none']).optional(),
  error,
  minY: z.number().optional(),
  maxY: z.number().optional(),
}

const labels = z.array(name).optional()
const color = z
  .string()
  .regex(/^#[\da-fA-F]{6}$/)
  .describe('#RRGGBB')
  .optional()
const points = {
  xVar: name,
  yVar: name,
  ...axes,
  dotSize: z.number().min(1).max(30).optional(),
}

export const plotSchemas = [
  z.strictObject({ page: z.literal(P.BASIC_BOX_PLOT), ...samples, raw: z.boolean().optional() }),
  z.strictObject({ page: z.literal(P.BASIC_LINE_PLOT), ...line }),
  z.strictObject({ page: z.literal(P.STACK_LINE_PLOT), ...line, stackVar: name }),
  z.strictObject({ page: z.literal(P.BASIC_BAR_PLOT), ...samples, ...bars }),
  z.strictObject({
    page: z.literal(P.GROUPED_BAR_PLOT),
    group: name,
    variables,
    ...axes,
    ...bars,
    gLabel: z.array(name).optional(),
    iLabel: z.array(name).optional(),
  }),
  z.strictObject({
    page: z.literal(P.BASIC_SCATTER_PLOT),
    ...points,
    group: name.optional(),
    band: z.boolean().optional(),
    regression: z.enum(['linear', 'exponential', 'logarithmic', 'polynomial', 'none']).optional(),
    formula: z.boolean().describe('显示回归方程，须指定回归类型').optional(),
  }),
  z.strictObject({
    page: z.literal(P.QQ_PLOT),
    ...points,
    xVar: name.describe('X 或 Y 可用 __stdnorm__ 表示标准正态分布'),
    standardize: z.boolean().optional(),
    dotCount: z.number().int().min(4).max(maxQQDots).optional(),
  }),
  z.strictObject({
    page: z.literal(P.PARALLEL_LINE_PLOT),
    variables: z.array(name).min(2),
    labels,
    lineWidth: z.number().min(1).max(10).optional(),
    lineColor: color,
  }),
  z.strictObject({
    page: z.literal(P.BASIC_PIE_PLOT),
    variable: name,
    label: z.enum(['count', 'percent', 'both']).optional(),
    labels,
  }),
  z.strictObject({
    page: z.literal(P.HISTOGRAM),
    variable: name,
    bins: z.number().int().min(1).max(200).optional(),
    binWidth: z.number().positive().optional(),
    density: z.boolean().optional(),
    kernel: z.boolean().optional(),
    ...axes,
  }),
  z.strictObject({ page: z.literal(P.VIOLIN), ...samples, rain: z.boolean().optional() }),
  z.strictObject({
    page: z.literal(P.PAIRED),
    variables: z.array(name).min(2),
    subject: name.optional(),
    ...axes,
  }),
  z.strictObject({ page: z.literal(P.SCATTER_MATRIX), variables: z.array(name).min(2).max(6) }),
  z.strictObject({
    page: z.literal(P.CORRELATION_MAP),
    variables: z.array(name).min(2).max(20),
    method: z.enum(['pearson', 'spearman']).optional(),
    missing: z.enum(['listwise', 'pairwise']).optional(),
    correction: z.enum(['none', 'holm', 'bonferroni', 'BH']).optional(),
  }),
  z.strictObject({
    page: z.literal(P.MATRIX_MAP),
    xVar: name,
    yVar: name,
    zVar: name,
    statistic,
    ...axes,
  }),
  z.strictObject({
    page: z.literal(P.LIKERT),
    variables,
    first: z.number().int().optional(),
    levels: z.number().int().min(2).max(9).optional(),
  }),
  z.strictObject({
    page: z.literal(P.FOREST),
    group: name,
    estimate: name,
    lower: name,
    upper: name,
    reference: z.number().optional(),
    xLabel: z.string().optional(),
  }),
  z.strictObject({
    page: z.literal(P.JOHNSON_NEYMAN),
    xVar: name,
    yVar: name,
    moderator: name,
    controls: z.array(name).optional(),
    ...axes,
  }),
] as const

export const plotSchema = z.discriminatedUnion('page', plotSchemas).meta({ type: 'object' })
export const layoutSchema = z.strictObject({
  title: z.string().max(160).optional(),
  note: z.string().max(300).optional(),
  width: z.number().min(80).max(220).optional(),
  digits: z.number().int().min(0).max(6).optional(),
  legend: z.enum(['top', 'bottom']).optional(),
  reverse: z.boolean().optional(),
  order: z.array(name).max(150).optional(),
  xOrder: z.array(name).max(150).optional(),
})
export type Layout = z.infer<typeof layoutSchema>
export type PlotInput = z.infer<typeof plotSchema>
export type PlotSpec = PlotInput & { layout?: Layout }
