import ecStat from 'echarts-stat'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { formatCoefficient } from '../utils'
import type { regressionLabels } from './options'

export function scatterPoints(
  rows: DataRow[],
  x: string,
  y: string,
  regression: keyof ReturnType<typeof regressionLabels>,
) {
  const points: number[][] = []
  const required = regression === 'none' ? 0 : regression === 'polynomial' ? 3 : 2
  const levels = new Set<number>()
  for (const row of rows) {
    const a = row[x],
      b = row[y]
    if (typeof a !== 'number' || typeof b !== 'number') continue
    if (regression === 'logarithmic' && a <= 0)
      throw new Error(
        tx('对数回归要求所有有效 X 值为正数', 'Logarithmic regression requires positive X values.'),
      )
    if (regression === 'exponential' && b <= 0)
      throw new Error(
        tx('指数回归要求所有有效 Y 值为正数', 'Exponential regression requires positive Y values.'),
      )
    if (levels.size < required) levels.add(a)
    points.push([a, b])
  }
  if (!points.length)
    throw new Error(tx('没有可绘制的完整数值记录', 'No complete numeric cases to plot.'))
  if (levels.size < required)
    throw new Error(
      tx(
        '绘制该回归线至少需要 {0} 个不同的 X 值',
        'This fit requires at least {0} distinct X values.',
        required,
      ),
    )
  return points
}

type Fit = Exclude<keyof ReturnType<typeof regressionLabels>, 'none'>

function origin(points: number[][], dimension: number) {
  let min = Infinity,
    max = -Infinity
  for (const point of points) {
    min = Math.min(min, point[dimension])
    max = Math.max(max, point[dimension])
  }
  // 常规量级保留熟悉的原式。基数远大于变化幅度时，平方和尤其是四次方和相减会损失精度。
  return min !== max && Math.abs(min) > 32 * (max - min) ? min : 0
}

function shifted(name: string, value: number) {
  return value ? `(${name} ${value > 0 ? '−' : '+'} ${Math.abs(value)})` : name
}

function signed(value: number) {
  return ` ${value < 0 ? '−' : '+'} ${formatCoefficient(Math.abs(value))}`
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// echarts-stat 的 expression 会把小斜率舍入成 0，实际用于绘线的 parameter 未包含在其类型声明中。
function equation(method: Fit, parameter: unknown, x0: number) {
  const x = shifted('x', x0)
  if (parameter && typeof parameter === 'object') {
    if (
      method === 'polynomial' &&
      Array.isArray(parameter) &&
      parameter.length === 3 &&
      parameter.every(finite)
    ) {
      const [a, b, c] = parameter
      return `${formatCoefficient(c)}${x}²${signed(b)}${x}${signed(a)}`
    }
    if (
      method === 'exponential' &&
      'coefficient' in parameter &&
      finite(parameter.coefficient) &&
      'index' in parameter &&
      finite(parameter.index)
    ) {
      return `${formatCoefficient(parameter.coefficient)} × e^(${formatCoefficient(parameter.index)}${x})`
    }
    if (
      (method === 'linear' || method === 'logarithmic') &&
      'gradient' in parameter &&
      finite(parameter.gradient) &&
      'intercept' in parameter &&
      finite(parameter.intercept)
    ) {
      const term = method === 'logarithmic' ? (x0 ? `ln(x / ${x0})` : 'ln(x)') : x
      return `${formatCoefficient(parameter.gradient)}${term}${signed(parameter.intercept)}`
    }
  }
  throw new Error(tx('无法读取回归系数', 'Could not read the regression coefficients.'))
}

/** 为时间戳等大基数变量平移坐标。回归类型、权重和原图使用的单位保持不变。 */
export function fitScatter(points: number[][], method: Fit) {
  const x0 = origin(points, 0)
  const y0 = method === 'exponential' ? 0 : origin(points, 1)
  const log = method === 'logarithmic' && x0 !== 0
  // ln(x/x0) = ln(x) − ln(x0)。先取差再 log1p，保留相邻大数之间的微小变化。
  const input =
    x0 || y0
      ? points.map(([x, y]) => [
          log ? Math.log1p((x - x0) / x0) : x - x0,
          y - y0,
          x, // echarts-stat 按拟合横坐标排序，第三列随观测保留原始横坐标
        ])
      : points
  const fit = ecStat.regression(log ? 'linear' : method, input, 2)
  const fitted = x0 || y0 ? fit.points.map(([, y, x]) => [x, y + y0]) : fit.points
  if (
    !('parameter' in fit) ||
    fitted.length !== points.length ||
    !fitted.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  )
    throw new Error(
      tx('无法拟合回归线，请检查数据和回归类型', 'Check the data and regression type.'),
    )
  return {
    points: fitted,
    expression: `${shifted('y', y0)} = ${equation(method, fit.parameter, x0)}`,
  }
}
