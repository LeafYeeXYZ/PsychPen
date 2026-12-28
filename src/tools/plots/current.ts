import { useNav } from '../../hooks/useNav'
import { usePlotRequest } from '../../hooks/usePlotRequest'
import { normalizePlotPage } from '../../lib/plots/options'
import { plotTool } from './index'

// 用户的图注、标签、顺序与未列出的字段留在本机。
const axes = [
  'variables',
  'variable',
  'group',
  'groupVar',
  'dataVar',
  'stackVar',
  'xVar',
  'yVar',
  'zVar',
  'moderator',
  'controls',
  'subject',
  'estimate',
  'lower',
  'upper',
] as const
const plotKeys = new Set([
  ...axes,
  'statistic',
  'label',
  'error',
  'smooth',
  'minY',
  'maxY',
  'complete',
  'density',
  'kernel',
  'bins',
  'binWidth',
  'levels',
  'first',
  'rain',
  'raw',
  'method',
  'correction',
  'reference',
  'band',
  'regression',
  'formula',
  'dotSize',
  'standardize',
  'dotCount',
  'lineWidth',
])

export function currentPlot() {
  const current = usePlotRequest.getState().current
  if (!current || useNav.getState().activeMainPage !== '绘图')
    throw new Error('当前页面没有已生成的图表')
  const settings = Object.fromEntries(
    Object.entries(current.values).filter(([key, value]) => plotKeys.has(key) && value != null),
  )
  return { values: current.values, settings: { page: current.page, ...settings } }
}

/** 对相同页面、相同变量做增量修改，手动设置的标签、图注和次序始终留在本机。 */
export function preparePlot(raw: unknown) {
  const { plot, reuse_current: reuse } = plotTool.schema.parse(
    raw && typeof raw === 'object' && 'plot' in raw
      ? { ...raw, plot: normalizePlotPage(raw.plot) }
      : raw,
  )
  if (!reuse) return { plot }
  const { values, settings } = currentPlot()
  const fields: Record<string, unknown> = { ...plot }
  const previous: Record<string, unknown> = { ...settings }
  if (
    plot.page !== settings.page ||
    axes.some((key) => JSON.stringify(previous[key]) !== JSON.stringify(fields[key]))
  )
    throw new Error('沿用图表设置时请保留图表类型和变量，修改变量时请新建图表')
  if (fields.regression === 'none' && fields.formula === undefined) fields.formula = false
  if (fields.regression && fields.regression !== 'linear' && fields.band === undefined)
    fields.band = false
  if (fields.bins !== undefined && fields.binWidth === undefined) delete previous.binWidth
  if (fields.binWidth !== undefined && fields.bins === undefined) delete previous.bins
  if (fields.density === false && fields.kernel === undefined) fields.kernel = false
  const merged = plotTool.schema.parse({ plot: { ...previous, ...fields } })
  const local: Record<string, unknown> = { ...values }
  if (!('bins' in previous)) delete local.bins
  if (!('binWidth' in previous)) delete local.binWidth
  return { plot: merged.plot, previous: local }
}
