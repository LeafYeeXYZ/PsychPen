import { meanError, type ErrorSize } from 'psychpen/descriptive'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { statistics } from './options'
import {
  axes,
  coord,
  dashes,
  extent,
  fills,
  groupSymbol,
  ink,
  lengthOf,
  limitGroups,
  numberLabel,
  Paper,
  pathOf,
  scale,
  xy,
  type Point,
} from './paper'
import {
  lineData,
  barData,
  type LineOptions,
  type BasicBarOptions,
  type GroupedBarOptions,
} from './seriesData'

export function errorDescription(kind: ErrorSize) {
  if (kind === 'ci') return tx('各均值的 95% 置信区间', '95% CI for each mean')
  if (kind === 'se') return '±1 SE'
  return '±' + kind + ' SD'
}
function errorNote(p: Paper, error: ErrorSize, single: boolean) {
  if (!error) return
  p.notes.push(
    tx(
      error === 'ci' ? '误差棒表示{0}。' : '误差棒表示 {0}。',
      'Error bars show {0}.',
      errorDescription(error),
    ) + (single ? tx('单个观测不绘制误差棒。', ' No error bars for single observations.') : ''),
  )
}
function whisker(p: Paper, x: number, a: number, b: number, r = 7) {
  p.line([x, a], [x, b])
  p.line([x - r, a], [x + r, a])
  p.line([x - r, b], [x + r, b])
}
function stroke(points: Point[], smooth: boolean) {
  if (!smooth || points.length < 3) return pathOf(points)
  let d = 'M' + xy(points[0])
  for (let i = 1; i < points.length; i++) {
    const [x, y] = points[i - 1],
      [x1, y1] = points[i]
    const m = coord((x + x1) / 2)
    d += 'C' + m + ' ' + coord(y) + ' ' + m + ' ' + coord(y1) + ' ' + xy([x1, y1])
  }
  return d
}
function sampleCounts(ns: number[]) {
  return 'n = ' + (new Set(ns).size === 1 ? ns[0] : ns.join(', '))
}
function placeLabels(p: Paper, frame: ReturnType<typeof axes>) {
  const boxes: number[][] = []
  let omitted = false
  return (x: number, top: number, bottom: number, text: string, below: boolean) => {
    const size = frame.step < 120 ? 16 : 19
    const width = lengthOf(text, size)
    const center = Math.max(frame.left + width / 2 + 5, Math.min(frame.right - width / 2 - 5, x))
    const a = center - width / 2 - 4,
      b = center + width / 2 + 4
    const available = below ? [bottom + size + 8, top - 12] : [top - 12, bottom + size + 8]
    for (const y of available) {
      const u = y - size - 2,
        v = y + 6
      if (v >= frame.bottom || u < frame.top - 16 || a < frame.left || b > frame.right) continue
      if (boxes.some(([l, r, t, h]) => a < r && b > l && u < h && v > t)) continue
      boxes.push([a, b, u, v])
      p.text(center, y, text, size)
      return
    }
    if (!omitted)
      p.notes.push(
        tx('空间不足的数值标签已省略。', 'Some values are omitted to avoid overlapping labels.'),
      )
    omitted = true
  }
}

export function lineFigure(p: Paper, rows: DataRow[], settings: LineOptions) {
  const { x: categories, xLabel, yLabel, series, summaries } = lineData(rows, settings)
  const xOrder = p.order(categories, 'xOrder')
  const x = xOrder.map((i) => categories[i])
  limitGroups(series.length, 12)
  limitGroups(x.length, 150)
  const error = settings.statistic === 'mean' ? (settings.error ?? 0) : 0
  const statistic = statistics()[settings.statistic]
  const groups = p.order(series.map((s) => s.name)).map((idx) => {
    const { name, data } = series[idx]
    const sample = summaries.get(name) ?? []
    const points = xOrder.map((i) => {
      const v = data[i]
      const { n = 0, sd } = sample[i] ?? {}
      const half = meanError(n, sd, error)
      return { v, n, half }
    })
    const counts = points.map((pt) => pt.n)
    const tag = sampleCounts(counts)
    if (!name || new Set(counts).size > 1) p.notes.push((name ? name + ' · ' : '') + tag)
    const label = name && new Set(counts).size === 1 ? name + ' (' + tag + ')' : name
    return { name, label, points }
  })
  const values = groups.flatMap((group) =>
    group.points.flatMap(({ v, half = 0 }) => (v === null ? [] : [v - half, v + half])),
  )
  const ys = scale(...extent(values), {
    min: settings.minY,
    max: settings.maxY,
    padding: settings.label ? 0.14 : 0.07,
    integer: settings.statistic === 'count',
  })
  const marker = (index: number) => groupSymbol(index, groups.length)
  p.legend(groups.flatMap(({ label }, i) => (label ? [{ label, index: marker(i) }] : [])))
  const a = axes(p, { x: xLabel, y: yLabel || statistic, ys, categories: x })
  const gap = error ? Math.min((a.step * 0.5) / series.length, 20) : 0
  const label = placeLabels(p, a)
  p.table = [
    [
      xLabel || tx('条件', 'Condition'),
      tx('组别', 'Group'),
      'n',
      statistic,
      ...(error ? [errorDescription(error)] : []),
    ],
  ]
  groups.forEach(({ name, points }, i) => {
    const mapped = points.map(({ v }, j) =>
      v === null ? null : ([a.X(j) + gap * (i - (groups.length - 1) / 2), a.Y(v)] as Point),
    )
    let segment: Point[] = []
    for (const position of [...mapped, null]) {
      if (position) segment.push(position)
      else if (segment.length) {
        p.path(
          stroke(segment, settings.smooth),
          2.65,
          ink,
          'none',
          dashes[marker(i) % dashes.length],
        )
        segment = []
      }
    }
    points.forEach(({ v, n, half }, j) => {
      const display = v === null ? '—' : numberLabel(v, p.digits, settings.statistic !== 'count')
      const range =
        v !== null && half != null
          ? [v - half, v + half].map((z) => numberLabel(z, p.digits)).join(' – ')
          : '—'
      p.table.push([x[j], name || '—', String(n), display, ...(error ? [range] : [])])
      const pos = mapped[j]
      if (!pos || v === null) return
      const top = a.Y(v + (half ?? 0)),
        bottom = a.Y(v - (half ?? 0))
      if (half !== undefined)
        whisker(p, pos[0], top, bottom, Math.min(7, (a.step / series.length) * 0.26))
      if (a.step >= 8 || error) p.dot(pos, marker(i))
      if (settings.label) {
        const rank = groups.filter((group) => (group.points[j].v ?? -Infinity) > v).length
        label(pos[0], Math.min(top, pos[1] - 4), Math.max(bottom, pos[1] + 4), display, rank > 0)
      }
    })
  })
  if (settings.type === 'peer')
    p.notes.push(
      settings.complete
        ? tx('仅纳入完整配对。', 'Complete pairs only.')
        : tx('各时点分别统计有效观测。', 'Each occasion uses its available observations.'),
    )
  if (settings.type === 'independent' && settings.statistic !== 'mean') p.notes.push(statistic)
  errorNote(
    p,
    error,
    groups.some((g) => g.points.some((pt) => pt.n === 1)),
  )
  return p.finish(a.end)
}

export function barFigure(
  p: Paper,
  rows: DataRow[],
  settings: BasicBarOptions | GroupedBarOptions,
) {
  const data = barData(rows, settings)
  const { xLabel, yLabel, series } = data
  const order = p.order(data.sourceKeys)
  const x = order.map((i) => data.x[i])
  const counts = data.counts.length === 1 ? data.counts : order.map((i) => data.counts[i])
  limitGroups(series.length, 8)
  limitGroups(x.length * series.length, 80)
  const { error, label } = settings
  const groups = series.map(({ name, bars }) => ({
    name,
    bars: order.map((idx, i) => {
      const { mean, sd } = bars[idx]
      const n = 'group' in settings || settings.type === 'independent' ? counts[i] : counts[0]
      return { n, mean, sd, half: meanError(n, sd, error) }
    }),
  }))
  const values = groups.flatMap((g) =>
    g.bars.flatMap(({ mean, half = 0 }) => [mean - half, mean + half]),
  )
  const ys = scale(...extent(values), {
    min: settings.minY,
    max: settings.maxY,
    zero: true,
    padding: label === 'none' ? 0.08 : 0.18,
  })
  p.legend(
    groups.flatMap(({ name }, i) =>
      name ? [{ index: i, label: name, kind: 'bar' as const }] : [],
    ),
  )
  const a = axes(p, { x: xLabel, y: yLabel || tx('均值', 'Mean'), categories: x, ys })
  if (ys.lo < 0 && ys.hi > 0) p.line([a.left, a.Y(0)], [a.right, a.Y(0)])
  const width = Math.min((a.step * 0.75) / groups.length, 105)
  p.table = [
    [
      xLabel || tx('类别', 'Category'),
      tx('变量', 'Variable'),
      'n',
      'M',
      'SD',
      ...(error ? [errorDescription(error)] : []),
    ],
  ]
  const place = placeLabels(p, a)
  groups.forEach(({ name, bars }, i) => {
    bars.forEach(({ mean, sd, n, half }, j) => {
      const x0 = a.X(j) + width * (i - (groups.length - 1) / 2)
      const y = a.Y(mean),
        base = a.Y(0)
      p.rect(x0 - width * 0.45, Math.min(y, base), width * 0.9, Math.abs(base - y), fills[i])
      const top = a.Y(mean + (half ?? 0)),
        bottom = a.Y(mean - (half ?? 0))
      if (half != null) whisker(p, x0, top, bottom, Math.min(width * 0.3, 10))
      const m = numberLabel(mean, p.digits, true),
        s = sd == null ? '—' : numberLabel(sd, p.digits, true)
      const range =
        half == null
          ? '—'
          : [mean - half, mean + half].map((v) => numberLabel(v, p.digits)).join(' – ')
      p.table.push([x[j], name || yLabel || '—', String(n), m, s, ...(error ? [range] : [])])
      if (label !== 'none')
        place(
          x0,
          top,
          bottom,
          label === 'both' ? m + ' (' + s + ')' : label === 'std' ? 'SD = ' + s : m,
          mean < 0,
        )
    })
  })
  p.notes.push(
    (counts.length > 1 && new Set(counts).size === 1 ? tx('每组 ', 'Per group, ') : '') +
      sampleCounts(counts) +
      ('group' in settings || settings.type === 'peer'
        ? tx('，仅纳入完整记录。', ', complete cases only.')
        : ''),
  )
  if (label === 'both') p.notes.push(tx('柱上标注为均值（标准差）。', 'Labels show mean (SD).'))
  errorNote(p, error, counts.includes(1))
  return p.finish(a.end)
}
