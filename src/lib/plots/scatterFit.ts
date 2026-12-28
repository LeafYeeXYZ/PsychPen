import { fitTrend, type Trend } from 'psychpen/regression'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { formatCoefficient } from '../utils'
import type { regressionLabels } from './options'
import { numberLabel } from './paper'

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

function shifted(name: string, value: number) {
  return value ? `(${name} ${value > 0 ? '−' : '+'} ${Math.abs(value)})` : name
}

export function scatterCurve(points: number[][], method: Trend, digits?: number) {
  const format = (v: number) =>
    digits == null ? formatCoefficient(v) : numberLabel(v, digits, true)
  const signed = (v: number) => ' ' + (v < 0 ? '−' : '+') + ' ' + format(Math.abs(v))
  const fit = fitTrend(
    points.map((p) => p[0]),
    points.map((p) => p[1]),
    method,
  )
  const [a, b, c] = fit.coefficients
  const x = shifted('x', fit.x0)
  const term = method === 'logarithmic' ? (fit.x0 ? `ln(x / ${fit.x0})` : 'ln(x)') : x
  const formula =
    method === 'polynomial'
      ? `${format(c)}${x}²${signed(b)}${x}${signed(a)}`
      : method === 'exponential'
        ? `${format(a)} × e^(${format(b)}${x})`
        : `${format(b)}${term}${signed(a)}`
  return { ...fit, expression: `${shifted('y', fit.y0)} = ${formula}` }
}
export function fitScatter(points: number[][], method: Trend) {
  const { predict, expression } = scatterCurve(points, method)
  return {
    points: points.map(([x]) => [x, predict(x)]).toSorted((a, b) => a[0] - b[0]),
    expression,
  }
}
