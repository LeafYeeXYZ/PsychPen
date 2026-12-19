import { z } from 'zod'

import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import {
  statistics,
  barLabels,
  errorMultipliers,
  maxQQDots,
  pieLabels,
  regressionLabels,
  wordFilters,
  wordRotations,
  wordShapes,
} from '../../lib/plots/options'
import { defineTool } from '../defineTool'
import { Funcs } from '../enum'

const name = z.string().min(1)
const variables = z.array(name).min(1)
const axes = { xLabel: z.string().optional(), yLabel: z.string().optional() }
const samples = {
  variables: variables.optional(),
  groupVar: name.optional(),
  dataVar: name.optional(),
  ...axes,
}
const statistic = z.enum(Object.keys(statistics)).optional()
const line = {
  ...samples,
  statistic,
  smooth: z.boolean().optional(),
  label: z.boolean().optional(),
  minY: z.number().optional(),
  maxY: z.number().optional(),
}
const bars = {
  label: z.enum(Object.keys(barLabels)).optional(),
  error: z.literal(errorMultipliers).optional(),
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
  dotSize: z.number().min(1).optional(),
}
const fontSize = z.number().min(1).max(100).optional()

export const plotSchemas = [
  z.strictObject({ page: z.literal(P.BASIC_BOX_PLOT), ...samples }),
  z.strictObject({ page: z.literal(P.BASIC_LINE_PLOT), ...line }),
  z.strictObject({ page: z.literal(P.STACK_LINE_PLOT), ...line, stackVar: name }),
  z.strictObject({ page: z.literal(P.BASIC_BAR_PLOT), ...samples, ...bars }),
  z.strictObject({
    page: z.literal(P.GROUPED_BAR_PLOT),
    group: name,
    variables,
    ...axes,
    ...bars,
    minY: z.number().optional(),
    gLabel: z.array(name).optional(),
    iLabel: z.array(name).optional(),
  }),
  z.strictObject({
    page: z.literal(P.THREE_D_BAR_PLOT),
    xVar: name,
    yVar: name,
    zVar: name,
    ...axes,
    zLabel: z.string().optional(),
    statistic,
    opacity: z.number().min(0).max(1).optional(),
  }),
  z.strictObject({
    page: z.literal(P.BASIC_SCATTER_PLOT),
    ...points,
    regression: z.enum(Object.keys(regressionLabels)).optional(),
    formula: z.boolean().describe('显示回归方程，须指定回归类型').optional(),
  }),
  z.strictObject({
    page: z.literal(P.THREE_D_SCATTER_PLOT),
    ...points,
    zVar: name,
    zLabel: z.string().optional(),
  }),
  z.strictObject({
    page: z.literal(P.QQ_PLOT),
    ...points,
    xVar: name.describe('X 或 Y 可用 __stdnorm__ 表示标准正态分布'),
    standardize: z.boolean().optional(),
    dotCount: z.number().int().min(4).max(maxQQDots).optional(),
  }),
  z.strictObject({
    page: z.literal(P.WORD_CLOUD_PLOT),
    variable: name,
    shape: z.enum(Object.keys(wordShapes)).optional(),
    color,
    min: fontSize,
    max: fontSize,
    rotation: z.enum(Object.keys(wordRotations)).describe('x 水平，y 加垂直，z 加倾斜').optional(),
    filter: z.array(z.enum(wordFilters.map((item) => item.value))).optional(),
    split: z.boolean().describe('自动分词，默认启用').optional(),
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
    label: z.enum(Object.keys(pieLabels)).optional(),
    labels,
  }),
] as const

export const plotTool = defineTool(
  Funcs.CREATE_PLOT,
  '绘制图表',
  '用筛选后数据直接绘图，保留可编辑表单，不用先导航。基础柱状、箱线和折线图选 variables（数值列数组）或 groupVar（分组列）+ dataVar（数值列），二选一。堆叠折线图另需 stackVar。分组柱状图用 group 和 variables，gLabel、iLabel 对应组和变量的标签。组和饼图类别与统计结果同序（数值升序或中文排序），不确定时保留原标签。柱状图 error 为标准差倍数，默认 1，0 关闭。三维柱状图 xVar、yVar 为分类列，zVar 为数值列。统计量默认均值。Q-Q 图用 __stdnorm__ 表示标准正态分布。每次生成会替换当前图表。',
  z.strictObject({
    plot: z.discriminatedUnion('page', plotSchemas).meta({ type: 'object' }),
    reuse_current: z
      .boolean()
      .describe(
        '调整当前图表时设为 true。先读取当前图表，保留相同的 page 和变量，只覆盖指定选项，省略的设置包括手动标签继续沿用。',
      )
      .optional(),
  }),
)
