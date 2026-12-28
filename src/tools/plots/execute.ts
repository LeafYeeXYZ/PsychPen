import type { z } from 'zod'

import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import { requestPlot } from '../../hooks/usePlotRequest'
import { tx } from '../../lib/locale'
import { barGroups, pieSlices, qqDotCount, validateColumns } from '../../lib/plots/columns'
import { checkRange, normalAxis } from '../../lib/plots/options'
import type { DataRow, Variable } from '../../types'
import { preparePlot } from './current'
import type { plotTool } from './index'

type PlotOptions = z.infer<typeof plotTool.schema>['plot']

/** 在切换页面前校验字段与样本，并映射为对应表单的真实参数。 */
export function plotFields(plot: PlotOptions, cols: Variable[], rows: DataRow[]) {
  if (!rows.length)
    throw new Error(tx('筛选后没有可用于绘图的数据', 'No rows to plot after filtering.'))
  if ('minY' in plot) checkRange(plot.minY, plot.maxY)
  const { page, ...fields } = plot
  switch (page) {
    case P.BASIC_BOX_PLOT:
    case P.BASIC_BAR_PLOT:
    case P.BASIC_LINE_PLOT:
    case P.STACK_LINE_PLOT: {
      const { page: _page, variables, groupVar, dataVar, ...other } = plot
      const stack = page === P.STACK_LINE_PLOT ? [plot.stackVar] : []
      if (variables && !groupVar && !dataVar) {
        validateColumns(variables, stack, cols, rows, page === P.BASIC_BAR_PLOT)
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
    case P.THREE_D_BAR_PLOT:
      validateColumns([plot.zVar], [plot.xVar, plot.yVar], cols, rows)
      break
    case P.GROUPED_BAR_PLOT:
      validateColumns(plot.variables, [plot.group], cols, rows)
      if (plot.gLabel?.length || plot.iLabel?.length)
        barGroups(rows, plot.group, plot.variables, plot)
      break
    case P.BASIC_SCATTER_PLOT:
      validateColumns([plot.xVar, plot.yVar], [], cols, rows)
      if (plot.formula && (!plot.regression || plot.regression === 'none'))
        throw new Error(
          tx('显示公式需要指定回归线类型', 'Choose a regression line to show its equation.'),
        )
      break
    case P.THREE_D_SCATTER_PLOT:
      validateColumns([plot.xVar, plot.yVar, plot.zVar], [], cols, rows)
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

export async function executePlot(
  raw: unknown,
  cols: Variable[],
  rows: DataRow[],
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const { plot, previous } = preparePlot(raw)
  const values = { ...previous, ...plotFields(plot, cols, rows) }
  await requestPlot(plot.page, values, signal)
  return { page: plot.page, values }
}
