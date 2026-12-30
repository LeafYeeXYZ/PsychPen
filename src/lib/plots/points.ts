import { quantilePairs } from 'psychpen/descriptive'
import { moderation } from 'psychpen/regression'

import type { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow } from '../../types'
import { numericColumns } from '../calculates/groups'
import { tx } from '../locale'
import { barGroups, qqDotCount } from './columns'
import { defaultDotSize, normalAxis, regressionLabels } from './options'
import {
  axes,
  dashes,
  extent,
  groupSymbol,
  ink,
  limitGroups,
  numberLabel,
  Paper,
  pathOf,
  scale,
  type Point,
} from './paper'
import { scatterCurve, scatterPoints } from './scatterFit'
import type { PlotInput } from './schema'

type Options<T extends PlotInput['page']> = Extract<PlotInput, { page: T }>
type BandPoint = { x: number; y: number; low?: number; high?: number }
function curve(a: ReturnType<typeof axes>, points: BandPoint[], p: Paper, index = 0) {
  if (points.some(({ low }) => low !== undefined)) {
    const edge = (side: 'low' | 'high') =>
      points.map((pt) => [a.X(pt.x), a.Y(pt[side] ?? pt.y)] as Point)
    p.path(pathOf([...edge('low'), ...edge('high').toReversed()]) + 'Z', 0, ink, ink, '', 0.12)
  }
  p.path(
    pathOf(points.map((pt) => [a.X(pt.x), a.Y(pt.y)])),
    2.7,
    ink,
    'none',
    dashes[index % dashes.length],
  )
}
export function scatterFigure(
  p: Paper,
  rows: DataRow[],
  opts: Options<typeof P.BASIC_SCATTER_PLOT>,
) {
  const { xVar, yVar, group, regression = 'none', formula, band } = opts
  const { groups, keys } = barGroups(rows, group, [xVar, yVar], undefined, 4)
  limitGroups(keys.length, 4)
  const groupsData = p.order(keys).map((k, i) => {
    const key = keys[k]
    const points = scatterPoints(groups.get(key) ?? [], xVar, yVar, regression)
    const title = (key ? key + ' · ' : '') + 'n = ' + points.length
    const fit = regression === 'none' ? undefined : scatterCurve(points, regression, p.digits)
    const [start, end] = extent(points.map((pt) => pt[0]))
    const line: BandPoint[] = []
    if (fit) {
      if (band && points.length <= 2)
        throw new Error(
          tx(
            '各组至少需要 3 对观测才能估计置信带。',
            'Each group needs at least 3 pairs for a confidence band.',
          ),
        )
      for (let j = 0; j <= 160; j++) {
        const t = j / 160
        const x =
          j === 0
            ? start
            : j === 160
              ? end
              : regression === 'logarithmic'
                ? Math.exp((1 - t) * Math.log(start) + t * Math.log(end))
                : start + t * (end - start)
        const interval = band ? fit.interval(x) : undefined
        line.push({ x, y: fit.predict(x), low: interval?.[0], high: interval?.[1] })
      }
    }
    return { key, i: groupSymbol(i, keys.length), points, title, line, equation: fit?.expression }
  })
  const xs = scale(...extent(groupsData.flatMap(({ points }) => points.map((pt) => pt[0]))))
  const ys = scale(
    ...extent(
      groupsData.flatMap(({ points, line }) => [
        ...points.map((pt) => pt[1]),
        ...line.flatMap(({ low, high, y }) => [low ?? y, high ?? y]),
      ]),
    ),
  )
  if (group)
    p.legend(
      groupsData.map(({ i, title }) => ({
        label: title,
        index: i,
        kind: regression === 'none' ? 'point' : 'line',
      })),
    )
  const a = axes(p, { x: opts.xLabel || xVar, y: opts.yLabel || yVar, xs, ys })
  p.table = [[group || tx('样本', 'Sample'), 'n', tx('拟合', 'Fit'), tx('方程', 'Equation')]]
  for (const { i, line } of groupsData) curve(a, line, p, i)
  for (const { i, key, points, line, equation, title } of groupsData) {
    p.dotSeries(
      points.length,
      (k) => [a.X(points[k][0]), a.Y(points[k][1])],
      i,
      (opts.dotSize ?? defaultDotSize) / 2,
      i % 2 === 1,
    )
    p.table.push([
      key || '—',
      String(points.length),
      regressionLabels()[regression],
      equation || '—',
    ])
    const summary = [!group ? title : formula ? key : '', line.length && formula ? equation : '']
      .filter(Boolean)
      .join(' · ')
    if (summary) p.notes.push(summary)
  }
  if (regression !== 'none' && !formula) p.notes.push(regressionLabels()[regression])
  if (band)
    p.notes.push(
      tx(
        '阴影表示均值响应的逐点 95% 置信区间。',
        'Shading shows pointwise 95% confidence intervals for the mean response.',
      ),
    )
  return p.finish(a.end)
}

const quantileTitle = (name: string) =>
  name === normalAxis ? tx('标准正态分位数', 'Standard normal quantile') : name

export function qqFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.QQ_PLOT>) {
  const { xVar, yVar, standardize = false, dotCount = qqDotCount(rows, xVar, yVar) } = opts
  const names = [xVar, yVar].filter((name) => name !== normalAxis)
  const data = numericColumns(rows, names)
  const get = (name: string) => (name === normalAxis ? null : data[names.indexOf(name)])
  const {
    points,
    reference: [[x0, y0], [x1, y1]],
  } = quantilePairs(get(xVar), get(yVar), dotCount, standardize)
  const xs = scale(...extent(points.map((q) => q[0]))),
    ys = scale(...extent(points.map((q) => q[1])))
  const xLabel = opts.xLabel || quantileTitle(xVar),
    yLabel = opts.yLabel || quantileTitle(yVar)
  const a = axes(p, { x: xLabel, y: yLabel, xs, ys })
  if (x1 > x0) {
    const slope = (y1 - y0) / (x1 - x0)
    const left = slope ? Math.max(xs.lo, x0 + (ys.lo - y0) / slope) : xs.lo
    const right = slope ? Math.min(xs.hi, x0 + (ys.hi - y0) / slope) : xs.hi
    const position = (x: number): Point => [a.X(x), a.Y(y0 + slope * (x - x0))]
    p.line(position(left), position(right), 1.8, '10 6')
    p.notes.push(
      tx(
        '虚线通过第 25 和第 75 百分位点。',
        'The dashed line passes through the 25th and 75th percentiles.',
      ),
    )
  }
  p.dots(
    points.map(([x, y]) => [a.X(x), a.Y(y)]),
    0,
    (opts.dotSize ?? defaultDotSize) / 2,
  )
  p.notes.unshift(
    'n = ' +
      data[0].length +
      ' · ' +
      tx('{0} 个分位点', '{0} quantiles', dotCount) +
      (standardize ? tx(' · 标准化样本', ' · Standardized sample') : ''),
  )
  p.table = [[xLabel, yLabel], ...points.map((pt) => pt.map((v) => numberLabel(v, p.digits)))]
  return p.finish(a.end)
}

export function moderationFigure(
  p: Paper,
  rows: DataRow[],
  opts: Options<typeof P.JOHNSON_NEYMAN>,
) {
  const { xVar, moderator, yVar, controls = [] } = opts
  const [x, w, y, ...adjustment] = numericColumns(rows, [xVar, moderator, yVar, ...controls])
  const [min, max] = extent(w)
  const points = Array.from({ length: 161 }, (_, i) => min + ((max - min) * i) / 160)
  const { regions, slopes } = moderation(x, w, y, { controls: adjustment, points })
  if (!regions || slopes.some((s) => !Number.isFinite(s.low) || !Number.isFinite(s.high)))
    throw new Error(
      tx(
        '无法估计条件效应区间，请检查残差和变量变异。',
        'Cannot estimate conditional intervals. Check residuals and variation.',
      ),
    )
  const xs = scale(min, max, { min, max }),
    ys = scale(...extent(slopes.flatMap((s) => [s.low, s.high])), { zero: true })
  const label =
    opts.yLabel || tx('{0} 对 {1} 的条件效应', 'Conditional effect of {0} on {1}', xVar, yVar)
  const a = axes(p, { x: opts.xLabel || moderator, y: label, xs, ys })
  p.line([a.left, a.Y(0)], [a.right, a.Y(0)], 1.8, '10 6')
  curve(
    a,
    slopes.map((s) => ({ x: s.at, y: s.b, low: s.low, high: s.high })),
    p,
  )
  for (const { start } of regions.sections.slice(1))
    p.line([a.X(start), a.bottom], [a.X(start), a.top], 1.6, '3 5')
  p.notes.push(
    'n = ' +
      x.length +
      ' · ' +
      tx(
        '阴影为条件斜率的逐点 95% 置信区间。',
        'Shading shows pointwise 95% confidence intervals for the slope.',
      ),
  )
  if (controls.length)
    p.notes.push(tx('控制变量为 {0}。', 'Adjusted for {0}.', controls.join(', ')))
  const ranges = regions.sections
    .filter((s) => s.significant)
    .map((s) => numberLabel(s.start, p.digits) + ' – ' + numberLabel(s.end, p.digits))
  p.notes.push(
    ranges.length
      ? tx(
          '观测范围内置信区间不含零的区段为 {0}（不含临界点）。',
          'Observed ranges excluding zero in the CI are {0} (excluding cutoffs).',
          ranges.join(', '),
        )
      : tx(
          '观测范围内的置信区间均包含零。',
          'Intervals include zero throughout the observed range.',
        ),
  )
  p.table = [
    [moderator, 'b', 'SE', tx('下限', 'Lower'), tx('上限', 'Upper')],
    ...slopes.map((s) => [s.at, s.b, s.se, s.low, s.high].map((v) => numberLabel(v, p.digits))),
  ]
  return p.finish(a.end)
}
