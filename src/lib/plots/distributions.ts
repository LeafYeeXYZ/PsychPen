import { boxSummary, densityCurve, histogram } from 'psychpen/descriptive'

import type { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow } from '../../types'
import { numericColumns, splitGroups } from '../calculates/groups'
import { tx } from '../locale'
import {
  axes,
  extent,
  ink,
  limitGroups,
  numberLabel,
  Paper,
  pathOf,
  scale,
  type Point,
} from './paper'
import type { PlotInput } from './schema'
import { selectedColumns, type Samples } from './seriesData'

export function histogramFigure(
  p: Paper,
  rows: DataRow[],
  opts: Extract<PlotInput, { page: typeof P.HISTOGRAM }>,
) {
  const { variable, binWidth, bins, density, kernel } = opts
  const [values] = numericColumns(rows, [variable])
  const bars = histogram(values, { bins, width: binWidth })
  const step = bars[0].upper - bars[0].lower
  const edgeDigits = Math.min(14, Math.max(p.digits, 1 - Math.floor(Math.log10(step))))
  const edge = (v: number) => String(+v.toFixed(edgeDigits))
  const kde = kernel ? densityCurve(values) : undefined
  const points = kde?.points ?? []
  const key = density ? 'density' : 'count'
  const xs = scale(
    ...extent([bars[0].lower, bars[bars.length - 1].upper, ...points.map((pt) => pt[0])]),
    { padding: 0 },
  )
  const ys = scale(0, Math.max(...bars.map((bin) => bin[key]), ...points.map((pt) => pt[1])), {
    zero: true,
    integer: !density,
  })
  const label = density ? tx('密度', 'Density') : tx('频数', 'Frequency')
  const a = axes(p, { x: opts.xLabel || variable, y: opts.yLabel || label, xs, ys })
  p.table = [
    [tx('下界', 'Lower'), tx('上界', 'Upper'), tx('频数', 'Frequency'), tx('密度', 'Density')],
  ]
  for (const bin of bars) {
    const y = a.Y(bin[key])
    p.rect(
      a.X(bin.lower),
      y,
      a.X(bin.upper) - a.X(bin.lower),
      a.Y(0) - y,
      '#e0e0e0',
      bars.length > 100 ? 0.7 : 1.5,
    )
    p.table.push([
      edge(bin.lower),
      edge(bin.upper),
      String(bin.count),
      numberLabel(bin.density, Math.max(4, p.digits)),
    ])
  }
  p.path(pathOf(points.map(([u, v]) => [a.X(u), a.Y(v)])), 3)
  p.notes.push(
    'n = ' +
      values.length +
      ' · ' +
      tx(
        '{0} 个分箱，组距为 {1}。各箱左闭右开，末箱包含上界。',
        '{0} bins of width {1}. Only the last bin includes its upper boundary.',
        bars.length,
        numberLabel(step, p.digits),
      ),
  )
  if (kde)
    p.notes.push(
      tx(
        '实线为高斯核密度估计，带宽为 {0}。',
        'The line shows a Gaussian kernel density estimate with bandwidth {0}.',
        numberLabel(kde.bandwidth, p.digits),
      ),
    )
  return p.finish(a.end)
}

type BoxOptions = Samples & { violin?: boolean; rain?: boolean; raw?: boolean }
export function boxFigure(p: Paper, rows: DataRow[], opts: BoxOptions) {
  const { variables, group } = selectedColumns(opts)
  const { groups, data } = group
    ? splitGroups(rows, variables[0], group)
    : {
        groups: variables,
        data: variables.map((name) => numericColumns(rows, [name])[0]),
      }
  limitGroups(groups.length, Math.floor(p.width / 41))
  const samples = p.order(groups).map((i) => {
    const values = data[i]
    const { box, outliers } = boxSummary(values)
    const kde = opts.violin ? densityCurve(values) : undefined
    return { values, label: groups[i], box, outliers, kde }
  })
  const ys = scale(
    ...extent(
      samples.flatMap(({ values, kde }) => (kde ? kde.points.map((pt) => pt[0]) : extent(values))),
    ),
  )
  const a = axes(p, {
    x: opts.xLabel || group || '',
    y: opts.yLabel || (group ? variables[0] : tx('数值', 'Value')),
    ys,
    categories: samples.map((s) => s.label),
  })
  p.table = [
    [
      group || tx('变量', 'Variable'),
      'n',
      tx('下须', 'Lower whisker'),
      'Q₁',
      tx('中位数', 'Median'),
      'Q₃',
      tx('上须', 'Upper whisker'),
      tx('离群值数', 'Outliers'),
    ],
  ]
  const full = Math.min(106, a.step * 0.415)
  const raw = opts.rain || opts.raw
  samples.forEach(({ values, label, kde, box, outliers }, i) => {
    const center = a.X(i)
    let x = center
    if (kde) {
      const peak = Math.max(...kde.points.map((q) => q[1]))
      const baseline = opts.rain ? center - full * 0.22 : center
      const width = opts.rain ? full * 0.8 : full
      const side = (sign: number): Point[] =>
        kde.points.map(([v, d]) => [baseline + ((sign * d) / peak) * width, a.Y(v)])
      p.path(
        pathOf([...side(-1), ...side(opts.rain ? 0 : 1).toReversed()]) + 'Z',
        1.6,
        ink,
        '#e5e5e5',
      )
    } else if (raw) x -= full * 0.35
    const r = full * (kde ? 0.15 : raw ? 0.38 : 0.68)
    const [low, q1, median, q3, high] = box.map(a.Y)
    p.line([x, low], [x, high])
    for (const y of [low, high]) p.line([x - r * 0.65, y], [x + r * 0.65, y])
    p.rect(x - r, q3, 2 * r, q1 - q3, 'white', 2)
    p.line([x - r, median], [x + r, median], 3)
    if (raw) {
      // The display offset is deterministic and never changes the measured coordinate.
      p.dotSeries(
        values.length,
        (j) => [center + full * (0.25 + 0.75 * ((j * 0.61803398875) % 1)), a.Y(values[j])],
        0,
        Math.min(3.3, full * 0.12),
        false,
        0.58,
      )
    } else
      p.dots(
        outliers.map((v) => [x, a.Y(v)]),
        0,
        4,
        true,
      )
    p.table.push([
      label,
      String(values.length),
      ...box.map((v) => numberLabel(v, p.digits)),
      String(outliers.length),
    ])
  })
  p.notes.push(
    'n = ' +
      samples.map((s) => s.values.length).join(', ') +
      ' · ' +
      tx(
        '箱体为中间 50%，横线为中位数，须延伸至 1.5 倍四分位距范围内的最远观测。',
        'Boxes show the middle 50% and median. Whiskers reach the farthest observations within 1.5 IQR of the quartiles.',
      ),
  )
  if (opts.violin)
    p.notes.push(
      tx('各组核密度曲线按各自峰值缩放。', 'Each kernel density is scaled to its own peak.'),
    )
  p.notes.push(
    raw
      ? tx(
          '点表示原始观测，左右错开以减少重叠。',
          'Dots show individual observations with horizontal jitter.',
        )
      : tx('空心点为须外的观测。', 'Open circles mark values beyond the whiskers.'),
  )
  return p.finish(a.end)
}
