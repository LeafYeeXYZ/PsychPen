import { max, mean, median, min, meanSummary, sum, type ErrorSize } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { sortGroupLabels } from '../calculates/groups'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import { barGroups } from './columns'
import { checkRange, checkDistinct, type barLabels, type statistics } from './options'
import { limitGroups } from './paper'

export type Statistic = keyof ReturnType<typeof statistics>
export interface Samples {
  type: 'peer' | 'independent'
  variables?: string[]
  groupVar?: string
  dataVar?: string
  xLabel?: string
  yLabel?: string
}
export interface LineOptions extends Samples {
  stackVar?: string
  statistic: Statistic
  error?: ErrorSize
  complete?: boolean
  smooth: boolean
  label: boolean
  maxY?: number
  minY?: number
}
interface BarSettings {
  xLabel?: string
  yLabel?: string
  label: keyof ReturnType<typeof barLabels>
  error: ErrorSize
  minY?: number
  maxY?: number
}
export type BasicBarOptions = Samples & BarSettings
export interface GroupedBarOptions extends BarSettings {
  group: string
  variables: string[]
  gLabel?: string[]
  iLabel?: string[]
}

// Keep rounded labels out of coordinate and error bar calculations.
export function formatPlotValue(value: number | null | undefined) {
  if (value == null) return '—'
  return value && Math.abs(value) < 0.0001 ? value.toExponential(3) : String(+value.toFixed(4))
}

export function summarize(values: number[], statistic: Statistic) {
  if (statistic === 'count') return values.length
  // Empty cells have a count of zero but no defined estimate.
  if (!values.length) return null
  return { mean, median, min, max, sum }[statistic](values)
}

export function selectedColumns(values: Samples) {
  if (values.type === 'peer') {
    if (!values.variables?.length) throw new Error(tx('请选择配对变量', 'Select paired variables'))
    return { variables: values.variables, group: undefined }
  }
  if (!values.dataVar || !values.groupVar)
    throw new Error(
      tx('请选择数据变量和分组变量', 'Select a numeric variable and a grouping variable.'),
    )
  return { variables: [values.dataVar], group: values.groupVar }
}

/**
 * Summarize each series by x category, optionally using only complete rows.
 * 按横轴类别汇总各序列，可选择仅使用完整行。
 */
export function lineData(rows: DataRow[], values: LineOptions) {
  const { stackVar, statistic, minY, maxY } = values
  const { group, variables } = selectedColumns(values)
  checkRange(minY, maxY)
  checkDistinct([...variables, ...(group ? [group] : []), ...(stackVar ? [stackVar] : [])])
  limitGroups(variables.length, 150)
  const lines = new Map<string, Map<string, number[]>>()
  const categories = new Set<string>()
  let numericGroup = true
  let numericStack = true
  for (const row of rows) {
    if ((stackVar && row[stackVar] === undefined) || (group && row[group] === undefined)) continue
    if (values.complete && !variables.every((k) => typeof row[k] === 'number')) continue
    const name = stackVar ? String(row[stackVar]) : ''
    const buckets = lines.get(name) ?? new Map<string, number[]>()
    for (const key of variables) {
      const value = row[key]
      if (typeof value !== 'number') continue
      const x = group ? String(row[group]) : key
      if (group) {
        categories.add(x)
        limitGroups(categories.size, 150)
        if (typeof row[group] !== 'number') numericGroup = false
      }
      if (stackVar && typeof row[stackVar] !== 'number') numericStack = false
      const sample = buckets.get(x) ?? []
      sample.push(value)
      buckets.set(x, sample)
    }
    if (buckets.size) lines.set(name, buckets)
    limitGroups(lines.size, 12)
  }
  if (!lines.size) throw new Error(tx('没有可用于绘图的记录', 'No observations to plot.'))
  const x = group ? sortGroupLabels(categories, numericGroup) : variables
  const summaries = new Map<string, (ReturnType<typeof meanSummary> | undefined)[]>()
  const series = sortGroupLabels(lines.keys(), numericStack).map((name) => {
    const buckets = lines.get(name)
    summaries.set(
      name,
      x.map((key) => {
        const sample = buckets?.get(key)
        return sample?.length ? meanSummary(sample) : undefined
      }),
    )
    return { name, data: x.map((key) => summarize(buckets?.get(key) ?? [], statistic)) }
  })
  return {
    x,
    series,
    summaries,
    xLabel: values.xLabel || group || '',
    yLabel: values.yLabel || (group ? variables[0] : ''),
  }
}

function barSummary(sample: number[]) {
  if (!sample.length)
    throw new Error(tx('没有可绘制的完整数值记录', 'No complete numeric cases to plot.'))
  const { mean: average, sd } = meanSummary(sample)
  return { mean: average, sd }
}

/**
 * Compute bar means, standard deviations and group counts from complete rows.
 * 按完整记录计算各柱的均值、标准差和各组样本量。
 */
export function barData(rows: DataRow[], values: BasicBarOptions | GroupedBarOptions) {
  const grouped = 'group' in values
  const { group, variables } = grouped ? values : selectedColumns(values)
  if (grouped) checkRange(values.minY, values.maxY)
  checkDistinct([...variables, ...(group ? [group] : [])])
  limitGroups(variables.length, grouped ? 8 : 80)
  const { groups, keys } = barGroups(
    rows,
    group,
    variables,
    grouped ? values : undefined,
    Math.floor(80 / variables.length),
  )
  if (!keys.length)
    throw new Error(tx('没有可绘制的完整数值记录', 'No complete numeric cases to plot.'))
  const samples = keys.map((key) => {
    const records = groups.get(key) ?? []
    return variables.map((name) => barSummary(records.map((row) => numericValue(row[name]))))
  })
  return {
    sourceKeys: group ? keys : variables,
    counts: keys.map((k) => groups.get(k)?.length ?? 0),
    x: group ? keys.map((key, i) => (grouped && values.gLabel?.[i]) || key) : variables,
    series: grouped
      ? variables.map((key, i) => ({
          name: values.iLabel?.[i] ?? key,
          bars: samples.map((items) => items[i]),
        }))
      : [{ name: '', bars: samples.flat() }],
    xLabel: values.xLabel || group || '',
    yLabel: values.yLabel || (!grouped && group ? variables[0] : ''),
  }
}

/** Summarize only observed pairs of categories. 仅汇总有观测值的类别组合。 */
export function matrixData(
  rows: DataRow[],
  xVar: string,
  yVar: string,
  zVar: string,
  statistic: Statistic,
) {
  checkDistinct([xVar, yVar, zVar])
  const columns = new Map<string, Map<string, number[]>>()
  const groups = new Set<string>()
  let xNumeric = true
  let yNumeric = true
  for (const row of rows) {
    const x = row[xVar],
      y = row[yVar],
      z = row[zVar]
    if (x === undefined || y === undefined || typeof z !== 'number') continue
    if (typeof x !== 'number') xNumeric = false
    if (typeof y !== 'number') yNumeric = false
    const column = columns.get(String(x)) ?? new Map<string, number[]>()
    const values = column.get(String(y)) ?? []
    values.push(z)
    column.set(String(y), values)
    columns.set(String(x), column)
    groups.add(String(y))
    limitGroups(columns.size, 20)
    limitGroups(groups.size, 30)
  }
  if (!columns.size) throw new Error(tx('没有可绘制的完整记录', 'No complete cases to plot.'))
  const x = sortGroupLabels(columns.keys(), xNumeric)
  const y = sortGroupLabels(groups, yNumeric)
  const yIndex = new Map(y.map((name, i) => [name, i]))
  const z: number[][] = []
  x.forEach((key, i) => {
    columns.get(key)?.forEach((values, name) => {
      z.push([i, numericValue(yIndex.get(name)), numericValue(summarize(values, statistic))])
    })
  })
  return { x, y, z }
}
