import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import { tx } from '../locale'
import { defaultDotSize, normalAxis } from './options'
import { plotSchema, layoutSchema, type PlotSpec } from './schema'

export const groupField: Partial<Record<P, string>> = {
  [P.STACK_LINE_PLOT]: 'stackVar',
  [P.BASIC_BAR_PLOT]: 'groupVar',
  [P.GROUPED_BAR_PLOT]: 'group',
  [P.VIOLIN]: 'groupVar',
  [P.BASIC_BOX_PLOT]: 'groupVar',
  [P.BASIC_SCATTER_PLOT]: 'group',
  [P.BASIC_PIE_PLOT]: 'variable',
  [P.MATRIX_MAP]: 'yVar',
  [P.FOREST]: 'group',
}
export const horizontalField: Partial<Record<P, string>> = {
  [P.MATRIX_MAP]: 'xVar',
  [P.BASIC_LINE_PLOT]: 'groupVar',
  [P.STACK_LINE_PLOT]: 'groupVar',
}
export type PlotValues = Record<string, unknown>
export function plotDefaults(page: P): PlotValues {
  const layout = {
    width: 150,
    digits: page === P.CORRELATION_MAP ? 3 : 2,
    legend: 'top',
    reverse: false,
  }
  switch (page) {
    case P.BASIC_BAR_PLOT:
      return { layout, type: 'independent', label: 'none', error: 1 }
    case P.GROUPED_BAR_PLOT:
      return { layout, label: 'none', error: 1 }
    case P.BASIC_BOX_PLOT:
      return { layout, type: 'peer', raw: false }
    case P.VIOLIN:
      return { layout, type: 'peer', rain: false }
    case P.BASIC_LINE_PLOT:
    case P.STACK_LINE_PLOT: {
      const grouped = page === P.STACK_LINE_PLOT
      return {
        layout,
        type: grouped ? 'peer' : 'independent',
        statistic: 'mean',
        smooth: false,
        label: true,
        error: grouped ? 'ci' : 0,
        complete: false,
      }
    }
    case P.BASIC_PIE_PLOT:
      return { layout, label: 'percent' }
    case P.PARALLEL_LINE_PLOT:
      return { layout, lineWidth: 2, lineColor: '#151515' }
    case P.BASIC_SCATTER_PLOT:
      return { layout, dotSize: defaultDotSize, regression: 'none', formula: false, band: false }
    case P.QQ_PLOT:
      return { layout, dotSize: defaultDotSize, xVar: normalAxis, standardize: false }
    case P.HISTOGRAM:
      return { layout, density: false, kernel: false }
    case P.CORRELATION_MAP:
      return { layout, method: 'pearson', correction: 'none', missing: 'listwise' }
    case P.LIKERT:
      return { layout, first: 1, levels: 5 }
    case P.MATRIX_MAP:
      return { layout, statistic: 'mean' }
    case P.FOREST:
      return { layout, reference: 0 }
    default:
      return { layout }
  }
}

function filled(values: PlotValues) {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length),
    ),
  )
}

/**
 * Validate plot settings and layout after removing empty and inactive fields.
 * 去除空字段和未启用的字段后，校验绘图参数和布局。
 */
export function plotFromForm(page: P, values: PlotValues): PlotSpec {
  const { type, layout, ...rest } = values
  const fields = filled(rest)
  if (type === 'peer') {
    delete fields.groupVar
    delete fields.dataVar
  } else if (type === 'independent') {
    delete fields.variables
    delete fields.complete
  }
  if (fields.statistic && fields.statistic !== 'mean') delete fields.error
  if (page === P.BASIC_SCATTER_PLOT) {
    if (fields.regression !== 'linear') delete fields.band
    if (!fields.regression || fields.regression === 'none') delete fields.formula
  }
  if (!fields.density) delete fields.kernel
  const parsed = plotSchema.safeParse({ ...fields, page })
  if (!parsed.success)
    throw new Error(
      tx(
        '绘图参数不完整或超出范围，请检查变量和数值。',
        'Check the selected variables and numeric limits.',
      ),
    )
  const paper = layoutSchema.safeParse(
    layout && typeof layout === 'object' ? filled({ ...layout }) : {},
  )
  if (!paper.success)
    throw new Error(
      tx(
        '请检查图宽、小数位数和注释长度。',
        'Check the figure width, decimal places and caption length.',
      ),
    )
  return { ...parsed.data, layout: paper.data }
}
