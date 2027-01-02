import { tx } from '../locale'
import { intervalFigure } from '../plots/comparisons'
import {
  Paper,
  axes,
  scale,
  extent,
  dashes,
  groupSymbol,
  ink,
  pathOf,
  type Point,
  numberLabel,
} from '../plots/paper'
import type { PublicationChart } from './linked'
import { missingFigure } from './missingFigure'
import { biplot, clusterScatter, dendrogram, type CaseMark } from './multivariateFigure'

/**
 * Render saved and current reports from their original plot coordinates.
 * 按原始绘图坐标渲染已保存的报告和当前报告。
 */
export function reportFigure(chart: PublicationChart, marks?: CaseMark[]) {
  if ('coefficients' in chart) {
    const paper = new Paper(chart.title, { digits: 3 })
    paper.notes.push(
      (chart.n ? 'n = ' + chart.n + ' · ' : '') +
        tx(
          '非标准化回归系数和 95% 置信区间，省略截距。',
          'Unstandardized coefficients and 95% confidence intervals. Intercept omitted.',
        ),
    )
    return intervalFigure(
      paper,
      chart.coefficients,
      [tx('变量', 'Variable'), 'B', tx('下限', 'Lower'), tx('上限', 'Upper')],
      'B (95% CI)',
      0,
    )
  }
  if (chart.missingMap) return missingFigure(chart, chart.missingMap)
  if (chart.dendrogram) return dendrogram(chart, chart.dendrogram)
  if (chart.vectors) return biplot(chart, chart.vectors)
  if (chart.series[0]?.cases) return clusterScatter(chart, marks)
  const { categories, series, x, y, title } = chart
  const p = new Paper(title)
  const roc = series[0]?.name === 'ROC' && !categories
  const panels = [...new Set(series.map((s) => s.panel))]
  const legends = [...new Set(series.map((s) => s.name))]
  const entries = series.map(({ name, scatter, data, panel, intervals }, i) => {
    const points: Point[] = data.map((value, k) => (typeof value === 'number' ? [k, value] : value))
    return {
      name,
      panel,
      intervals,
      i: categories ? groupSymbol(legends.indexOf(name), legends.length) : i,
      scatter,
      points,
      markers: !roc && !scatter && (!!categories || points.length > 2) && points.length <= 50,
    }
  })
  const xs = categories
    ? undefined
    : roc
      ? scale(0, 1, { min: 0, max: 1 })
      : scale(...extent(entries.flatMap((e) => e.points.map((pt) => pt[0]))))
  const ys = roc
    ? scale(0, 1, { min: 0, max: 1 })
    : scale(...extent(entries.flatMap((e) => e.intervals?.flat() ?? e.points.map((pt) => pt[1]))))
  p.legend(
    entries
      .filter((e) => e.panel === panels[0])
      .map(({ name, i, scatter, markers }) => ({
        label: name,
        index: i,
        kind: scatter ? 'point' : markers ? 'line' : 'curve',
      })),
  )
  const bounds = series.some((s) => s.intervals)
  p.table = [
    [tx('系列', 'Series'), x, y, ...(bounds ? [tx('下限', 'Lower'), tx('上限', 'Upper')] : [])],
  ]
  let end = p.top
  for (const panel of panels) {
    if (panel) {
      p.text(p.width / 2, p.top + 20, panel, 21)
      p.top += 34
    }
    const a = axes(p, { x, y, xs, ys, categories, height: roc ? p.width - 147 : undefined })
    end = a.end
    for (const { i, points, name, scatter, markers, intervals } of entries.filter(
      (e) => e.panel === panel,
    )) {
      intervals?.forEach(([low, high], k) => {
        const x0 = a.X(k),
          top = a.Y(high),
          bottom = a.Y(low)
        p.line([x0, top], [x0, bottom])
        for (const y0 of [top, bottom]) p.line([x0 - 5, y0], [x0 + 5, y0])
      })
      const mapped: Point[] = points.map(([u, v]) => [a.X(u), a.Y(v)])
      if (scatter) {
        p.dots(mapped, i, 3.7)
        p.notes.push('n = ' + points.length)
      } else {
        p.path(pathOf(mapped), 2.7, ink, 'none', dashes[i % dashes.length])
        if (markers) for (const pos of mapped) p.dot(pos, i, 5.5)
      }
      if (points.length <= 1000) {
        for (const [u, v] of points)
          p.table.push([
            panel ? panel + ' · ' + name : name,
            categories?.[u] ?? numberLabel(u, 3),
            numberLabel(v, 3),
            ...(intervals ? intervals[u].map((bound) => numberLabel(bound, 3)) : []),
          ])
      } else
        p.table.push([
          name,
          'n = ' + points.length,
          extent(points.map((pt) => pt[1]))
            .map((v) => numberLabel(v, 3))
            .join(' – '),
        ])
    }
    p.top = end + 32
  }
  return p.finish(end)
}
