import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow, Variable } from '../../types'
import { checkColumns } from '../checkers'
import { tx } from '../locale'
import { barGroups, pieSlices, qqDotCount, validateColumns } from './columns'
import { checkDistinct, checkRange, normalAxis } from './options'
import type { PlotInput } from './schema'

/**
 * Validate the selected columns and observations before opening the plot form.
 * 打开绘图表单前校验所选列和观测值。
 */
export function plotFields(plot: PlotInput, cols: Variable[], rows: DataRow[]) {
  if (!rows.length)
    throw new Error(tx('筛选后没有可用于绘图的数据', 'No rows to plot after filtering.'))
  if ('minY' in plot) checkRange(plot.minY, plot.maxY)
  const { page, ...fields } = plot
  switch (page) {
    case P.VIOLIN:
    case P.BASIC_BOX_PLOT:
    case P.BASIC_BAR_PLOT:
    case P.BASIC_LINE_PLOT:
    case P.STACK_LINE_PLOT: {
      const { page: _page, variables, groupVar, dataVar, ...other } = plot
      const stack = page === P.STACK_LINE_PLOT ? [plot.stackVar] : []
      if (variables && !groupVar && !dataVar) {
        validateColumns(
          variables,
          stack,
          cols,
          rows,
          page === P.BASIC_BAR_PLOT || ('complete' in plot && !!plot.complete),
        )
        return { type: 'peer', variables, ...other }
      }
      if (dataVar && groupVar && !variables) {
        validateColumns([dataVar], [groupVar, ...stack], cols, rows)
        return { type: 'independent', dataVar, groupVar, ...other }
      }
      throw new Error(
        tx(
          '请只传 variables 数组，或同时传 groupVar 和 dataVar',
          'Use either variables or the pair groupVar and dataVar.',
        ),
      )
    }
    case P.MATRIX_MAP:
      validateColumns([plot.zVar], [plot.xVar, plot.yVar], cols, rows)
      break
    case P.GROUPED_BAR_PLOT:
      validateColumns(plot.variables, [plot.group], cols, rows)
      if (plot.gLabel?.length || plot.iLabel?.length)
        barGroups(rows, plot.group, plot.variables, plot)
      break
    case P.BASIC_SCATTER_PLOT:
      validateColumns([plot.xVar, plot.yVar], plot.group ? [plot.group] : [], cols, rows)
      if (plot.band && plot.regression !== 'linear')
        throw new Error(tx('置信带需要线性回归。', 'A confidence band requires a linear fit.'))
      if (plot.formula && (!plot.regression || plot.regression === 'none'))
        throw new Error(
          tx('显示公式需要指定回归线类型', 'Choose a regression line to show its equation.'),
        )
      break
    case P.HISTOGRAM:
      validateColumns([plot.variable], [], cols, rows)
      if (plot.bins != null && plot.binWidth != null)
        throw new Error(tx('分箱数和组距只填一项。', 'Specify either a bin count or a bin width.'))
      if (plot.kernel && !plot.density)
        throw new Error(tx('请先选择密度刻度。', 'Choose density for the kernel curve.'))
      break
    case P.CORRELATION_MAP:
      if (plot.missing === 'pairwise') {
        checkDistinct(plot.variables)
        checkColumns(cols, plot.variables, [])
      } else validateColumns(plot.variables, [], cols, rows)
      break
    case P.SCATTER_MATRIX:
    case P.PAIRED:
      validateColumns(
        plot.variables,
        'subject' in plot && plot.subject ? [plot.subject] : [],
        cols,
        rows,
      )
      break
    case P.LIKERT:
      validateColumns([], plot.variables, cols, rows, false)
      break
    case P.FOREST:
      validateColumns([plot.estimate, plot.lower, plot.upper], [plot.group], cols, rows)
      break
    case P.JOHNSON_NEYMAN:
      validateColumns(
        [plot.xVar, plot.yVar, plot.moderator, ...(plot.controls ?? [])],
        [],
        cols,
        rows,
      )
      break
    case P.QQ_PLOT:
      if (plot.xVar === plot.yVar)
        throw new Error(tx('Q-Q 图的两轴须不同', 'Use different axes for the Q–Q plot.'))
      validateColumns(
        [plot.xVar, plot.yVar].filter((key) => key !== normalAxis),
        [],
        cols,
        rows,
      )
      return { ...fields, dotCount: plot.dotCount ?? qqDotCount(rows, plot.xVar, plot.yVar) }
    case P.PARALLEL_LINE_PLOT:
      validateColumns([], plot.variables, cols, rows)
      if (plot.labels?.length && plot.labels.length !== plot.variables.length)
        throw new Error(tx('标签数量必须与变量数量相同', 'Enter one label per variable.'))
      break
    case P.BASIC_PIE_PLOT:
      validateColumns([], [plot.variable], cols, rows)
      if (plot.labels?.length) pieSlices(rows, plot.variable, plot.labels)
      break
  }
  return fields
}
