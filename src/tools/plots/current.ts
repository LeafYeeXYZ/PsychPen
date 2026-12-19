import { useNav } from '../../hooks/useNav'
import { usePlotRequest } from '../../hooks/usePlotRequest'
import { plotTool } from './index'

// 绘图表单中的标签、颜色对象、自定义正则及新字段均不自动交给模型。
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
] as const
const plotKeys = new Set([
  ...axes,
  'statistic',
  'label',
  'error',
  'smooth',
  'minY',
  'maxY',
  'opacity',
  'regression',
  'formula',
  'dotSize',
  'standardize',
  'dotCount',
  'lineWidth',
  'shape',
  'min',
  'max',
  'rotation',
  'split',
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

/** 对相同页面、相同变量做增量修改，手动设置的标签、颜色和过滤规则始终留在本机。 */
export function preparePlot(raw: unknown) {
  const { plot, reuse_current: reuse } = plotTool.schema.parse(raw)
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
  const merged = plotTool.schema.parse({ plot: { ...settings, ...fields } })
  return { plot: merged.plot, previous: values }
}
