import { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { ReportChart } from '../calculates/analysisResult'
import { tx } from '../locale'
import type { Entry } from '../records/report'
import type { ResultTable } from './table'

interface CoefficientChart {
  title: string
  n?: number
  coefficients: { name: string; b: number; low: number; high: number }[]
}
export type PublicationChart = ReportChart | CoefficientChart

/**
 * Build a coefficient plot from full-precision estimates and 95% confidence intervals.
 * 用未舍入的估计值和 95% 置信区间绘制系数图。
 */
export function coefficientChart(tables: ResultTable[] | undefined): CoefficientChart | undefined {
  const simple = tables?.find(
    (t) => t.id === 'model' && t.confidence === 95 && t.headers[6] === 'SE (b)',
  )
  if (simple) {
    const name = tables?.find((t) => t.id === 'summary')?.rows[0]?.[0]
    const b = simple.rows[0]?.[1],
      range = simple.rows[0]?.[7]
    if (
      typeof name !== 'string' ||
      typeof b !== 'object' ||
      b.kind !== 'estimate' ||
      typeof range !== 'object' ||
      range.kind !== 'interval'
    )
      return
    return {
      title: tx('回归系数图', 'Coefficient plot'),
      n: simple.n,
      coefficients: [{ name, b: b.value, low: range.lower, high: range.upper }],
    }
  }
  const table = tables?.findLast(
    (t) =>
      /^coef\d*$/.test(t.id) &&
      t.headers[1] === 'B' &&
      t.headers[2] === 'SE' &&
      t.confidence === 95,
  )
  if (!table || table.rows.length < 2 || table.rows.length > 41) return
  const coefficients: CoefficientChart['coefficients'] = []
  for (const [name, b, , range] of table.rows.slice(1)) {
    if (
      typeof name !== 'string' ||
      typeof b !== 'object' ||
      b.kind !== 'estimate' ||
      typeof range !== 'object' ||
      range.kind !== 'interval'
    )
      return
    coefficients.push({ name, b: b.value, low: range.lower, high: range.upper })
  }
  return { title: tx('回归系数图', 'Coefficient plot'), n: table.n, coefficients }
}

export function linkedPlot({ method, values }: Pick<Entry, 'method' | 'values'>) {
  const v: Record<string, unknown> = { ...values }
  switch (method) {
    case 'PEARSON_CORRELATION_TEST':
    case 'SPEARMAN': {
      const pearson = method === 'PEARSON_CORRELATION_TEST'
      // Heatmaps would label the same coefficients with parametric p values.
      if (pearson && v.permutation && v.permutation !== 'none') return
      const variables = pearson ? v.variable : v.variables
      if (!Array.isArray(variables) || variables.length > 20) return
      return {
        page: P.CORRELATION_MAP,
        variables,
        method: pearson ? 'pearson' : 'spearman',
        correction: v.correction ?? 'none',
        missing: v.missing ?? 'listwise',
      }
    }
    case 'ONE_SAMPLE_T_TEST':
      return { page: P.HISTOGRAM, variable: v.variable }
    case 'PEER_SAMPLE_T_TEST':
      return { page: P.PAIRED, variables: [v.variable1, v.variable2] }
    case 'WILCOXON':
    case 'FRIEDMAN':
      return { page: P.PAIRED, variables: v.variables }
    case 'PEER_ANOVA':
      return { page: P.BASIC_LINE_PLOT, variables: v.value, complete: true, error: 'ci' }
    case 'MIXED_ANOVA':
      return {
        page: P.STACK_LINE_PLOT,
        variables: v.variables,
        stackVar: v.group,
        complete: true,
        error: 'ci',
      }
    case 'TWO_SAMPLE_T_TEST':
    case 'WELCH_T_TEST':
      return {
        page: P.BASIC_BAR_PLOT,
        groupVar: v.groupVar,
        dataVar: v.dataVar,
        error: 'ci',
        label: 'mean',
      }
    case 'ONE_WAY_ANOVA':
    case 'WELCH_ANOVA':
    case 'MANN_WHITNEY':
    case 'KRUSKAL_WALLIS':
      return { page: P.BASIC_BOX_PLOT, groupVar: v.group, dataVar: v.value, raw: true }
    case 'ONE_LINEAR_REGRESSION':
      return {
        page: P.BASIC_SCATTER_PLOT,
        xVar: v.x,
        yVar: v.y,
        regression: 'linear',
        band: true,
        formula: true,
      }
    case 'MODERATION':
      if (v.kind !== 'categorical')
        return {
          page: P.JOHNSON_NEYMAN,
          xVar: v.x,
          yVar: v.y,
          moderator: v.w,
          controls: v.controls,
        }
  }
}
