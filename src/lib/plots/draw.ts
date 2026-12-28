import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow, Variable } from '../../types'
import { menuName } from '../menu'
import { forestFigure, likertFigure, pairedFigure, parallelFigure, pieFigure } from './comparisons'
import { boxFigure, histogramFigure } from './distributions'
import { plotFields } from './fields'
import { correlationFigure, matrixFigure, scatterMatrixFigure } from './matrices'
import { Paper, type Figure } from './paper'
import { moderationFigure, qqFigure, scatterFigure } from './points'
import type { PlotSpec } from './schema'
import { barFigure, lineFigure } from './series'

export function drawPlot(spec: PlotSpec, rows: DataRow[], cols: Variable[]): Figure {
  plotFields(spec, cols, rows)
  const p = new Paper(menuName(spec.page), spec.layout)
  const type = 'variables' in spec && spec.variables ? 'peer' : 'independent'
  switch (spec.page) {
    case P.BASIC_BAR_PLOT:
      return barFigure(p, rows, {
        ...spec,
        type,
        label: spec.label ?? 'none',
        error: spec.error ?? 1,
      })
    case P.GROUPED_BAR_PLOT:
      return barFigure(p, rows, { ...spec, label: spec.label ?? 'none', error: spec.error ?? 1 })
    case P.BASIC_LINE_PLOT:
    case P.STACK_LINE_PLOT:
      return lineFigure(p, rows, {
        ...spec,
        type,
        statistic: spec.statistic ?? 'mean',
        smooth: spec.smooth ?? false,
        label: spec.label ?? true,
        error: spec.error ?? (spec.page === P.STACK_LINE_PLOT ? 'ci' : 0),
      })
    case P.BASIC_BOX_PLOT:
    case P.VIOLIN:
      return boxFigure(p, rows, { ...spec, type, violin: spec.page === P.VIOLIN })
    case P.HISTOGRAM:
      return histogramFigure(p, rows, spec)
    case P.BASIC_PIE_PLOT:
      return pieFigure(p, rows, { ...spec, label: spec.label ?? 'percent' })
    case P.BASIC_SCATTER_PLOT:
      return scatterFigure(p, rows, spec)
    case P.QQ_PLOT:
      return qqFigure(p, rows, spec)
    case P.JOHNSON_NEYMAN:
      return moderationFigure(p, rows, spec)
    case P.PARALLEL_LINE_PLOT:
      return parallelFigure(p, rows, cols, spec)
    case P.PAIRED:
      return pairedFigure(p, rows, spec)
    case P.MATRIX_MAP:
      return matrixFigure(p, rows, spec)
    case P.CORRELATION_MAP:
      return correlationFigure(p, rows, spec)
    case P.SCATTER_MATRIX:
      return scatterMatrixFigure(p, rows, spec)
    case P.FOREST:
      return forestFigure(p, rows, spec)
    case P.LIKERT:
      return likertFigure(p, rows, spec)
  }
}
