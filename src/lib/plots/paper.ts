import { tx } from '../locale'
import type { Layout } from './schema'

export type Point = [number, number]
export const ink = '#151515'
export const fills = ['#fafafa', '#828282', '#ccc', '#454545', '#aaa', '#666', '#e4e4e4', '#333']
/**
 * Use consistent symbols for the same ordered pair of groups across figures.
 * 两组顺序相同时，各图使用相同的组别符号。
 */
export function groupSymbol(index: number, count: number) {
  return count === 2 ? 1 - index : index
}
export const dashes = ['', '12 7', '3 5', '15 5 3 5', '18 5', '7 4 2 4']
type Justify = 'start' | 'middle' | 'end'
type Mark =
  | {
      kind: 'path'
      d: string
      stroke: string
      fill: string
      width: number
      dash: string
      opacity: number
    }
  | {
      kind: 'text'
      x: number
      y: number
      label: string
      size: number
      anchor: Justify
      angle: number
      fill: string
    }
export interface Figure {
  width: number
  height: number
  mm: number
  title: string
  marks: Mark[]
  description: string
  table: string[][]
}
export function coord(x: number) {
  if (!Number.isFinite(x))
    throw new Error(
      tx('坐标超出可绘制的数值范围。', 'The coordinate is outside the supported numeric range.'),
    )
  return Math.round(x * 100) / 100
}
export function xy([x, y]: Point) {
  return coord(x) + ' ' + coord(y)
}
export function pathOf(points: Point[]) {
  return points.length ? 'M' + points.map(xy).join('L') : ''
}
export function lengthOf(s: string, size: number) {
  let n = 0
  for (const ch of s) n += ch.charCodeAt(0) < 256 ? 0.6 : 1.1
  return n * size
}

export function lines(s: string, w: number, size: number) {
  const result: string[] = []
  let part = ''
  for (const token of s.trim().match(/[A-Za-z0-9.]+|./gu) ?? []) {
    if (lengthOf(part + token, size) > w && part && !'。，、,.）)]'.includes(token)) {
      result.push(part.trim())
      part = ''
    }
    for (const ch of token) {
      if (lengthOf(part + ch, size) > w + size && part) {
        result.push(part)
        part = ''
      }
      part += ch
    }
  }
  if (part.trim()) result.push(part.trim())
  return result
}

export function numberLabel(n: number, digits = 2, fixed = false) {
  if (!Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  if (abs >= 1e7 || (abs && abs < 0.5 * 10 ** -digits))
    return n.toExponential(Math.max(digits, 1)).replace('e+', 'e')
  const result = n.toFixed(digits)
  return fixed ? result : String(Number(result))
}

function symbol([x, y]: Point, r: number, kind = 0) {
  switch (kind % 4) {
    case 1:
      return 'M' + xy([x - r, y - r]) + 'h' + 2 * r + 'v' + 2 * r + 'h-' + 2 * r + 'Z'
    case 2:
      return (
        pathOf([
          [x, y - r * 1.25],
          [x + r * 1.15, y + r],
          [x - r * 1.15, y + r],
        ]) + 'Z'
      )
    case 3:
      return (
        pathOf([
          [x, y - r * 1.3],
          [x + r, y],
          [x, y + r * 1.3],
          [x - r, y],
        ]) + 'Z'
      )
    default:
      return (
        'M' +
        xy([x - r, y]) +
        'a' +
        r +
        ' ' +
        r +
        ' 0 1 0 ' +
        2 * r +
        ' 0a' +
        r +
        ' ' +
        r +
        ' 0 1 0 -' +
        2 * r +
        ' 0Z'
      )
  }
}

type Legend = {
  label: string
  index: number
  kind?: 'bar' | 'point' | 'line' | 'curve'
  color?: string
}
export class Paper {
  width: number
  mm: number
  digits: number
  top = 24
  title: string
  layout: Layout
  marks: Mark[] = []
  table: string[][] = []
  notes: string[] = []
  bottomLegend: Legend[] = []
  mergedDots = false
  constructor(title: string, layout: Layout = {}) {
    this.layout = layout
    this.mm = layout.width ?? 150
    this.width = this.mm * 6
    this.digits = layout.digits ?? 2
    this.title = layout.title?.trim() || title
    if (layout.title?.trim()) {
      for (const row of lines(this.title, this.width - 54, 25)) {
        this.text(this.width / 2, this.top + 19, row, 25)
        this.top += 34
      }
      this.top += 9
    }
  }
  text(
    x: number,
    y: number,
    label: string,
    size = 20,
    anchor: Justify = 'middle',
    angle = 0,
    fill = ink,
  ) {
    if (!label) return
    this.marks.push({
      kind: 'text',
      x: coord(x),
      y: coord(y),
      label: label.replace(/[\p{Cc}]/gu, ' '),
      size,
      anchor,
      angle,
      fill,
    })
  }
  path(d: string, width = 2, stroke = ink, fill = 'none', dash = '', opacity = 1) {
    if (d) this.marks.push({ kind: 'path', d, stroke, fill, width, dash, opacity })
  }
  rect(x: number, y: number, w: number, h: number, fill: string, width = 1.5, stroke = ink) {
    this.path(
      'M' + xy([x, y]) + 'h' + coord(w) + 'v' + coord(h) + 'h' + coord(-w) + 'Z',
      width,
      stroke,
      fill,
    )
  }
  line(a: Point, b: Point, width = 1.8, dash = '', stroke = ink) {
    this.path(pathOf([a, b]), width, stroke, 'none', dash)
  }
  dot(pos: Point, index: number, r = 6, color = ink) {
    this.path(symbol(pos, r, index), 2, color, index % 2 ? '#fff' : color)
  }
  dots(points: Point[], index: number, r: number, open = false, opacity = 0.7) {
    this.dotSeries(points.length, (i) => points[i], index, r, open, opacity)
  }
  /**
   * Dense plots merge nearby marks for display only. Statistics use every observation.
   * 密集图仅在显示时合并相邻标记，统计量仍按全部观测计算。
   */
  dotSeries(
    count: number,
    position: (i: number) => Point,
    index: number,
    r: number,
    open = false,
    opacity = 0.7,
    dense = count > 20_000,
    color = ink,
  ) {
    r = coord(r)
    const seen = dense ? new Set<number>() : undefined
    const unit = Math.max(1, r * 0.6)
    let parts: string[] = []
    const emit = () => {
      this.path(parts.join(''), open ? 1.4 : 0, color, open ? 'none' : color, '', opacity)
      parts = []
    }
    for (let i = 0; i < count; i++) {
      const q = position(i)
      if (seen) {
        const key = Math.round(q[0] / unit) * 65536 + Math.round(q[1] / unit)
        if (seen.has(key)) {
          this.mergedDots = true
          continue
        }
        seen.add(key)
      }
      parts.push(symbol(q, r, index))
      if (parts.length === 1000) emit()
    }
    if (parts.length) emit()
  }
  legend(entries: Legend[], bottom = false) {
    if (!entries.length) return
    if (!bottom && this.layout.legend === 'bottom') {
      this.bottomLegend = entries
      return
    }
    const rows: { entry: Legend; labels: string[]; w: number }[][] = [[]]
    let used = 0
    const limit = this.width - 38
    for (const entry of entries) {
      const labels = lines(entry.label, limit - 130, 20)
      const w = Math.max(...labels.map((t) => lengthOf(t, 20)), 0) + 111
      if (used && used + w > limit) {
        rows.push([])
        used = 0
      }
      used += w
      rows[rows.length - 1].push({ entry, labels, w })
    }
    for (const row of rows) {
      let x = (this.width - row.reduce((sum, l) => sum + l.w, 0)) / 2 + 13
      const y = this.top + 11
      for (const {
        entry: { index, kind, color },
        labels,
        w,
      } of row) {
        if (kind === 'bar') this.rect(x + 13, y - 8, 35, 16, color ?? fills[index % fills.length])
        else {
          if (kind !== 'point') this.line([x, y], [x + 60, y], 2.5, dashes[index % dashes.length])
          if (kind !== 'curve') this.dot([x + 30, y], index, 6, color)
        }
        labels.forEach((t, i) => this.text(x + 73, y + 7 + i * 26, t, 20, 'start'))
        x += w
      }
      this.top += Math.max(...row.map((l) => l.labels.length)) * 26 + 9
    }
    this.top += 14
  }
  /**
   * Return a shared index order for labels, observations, error bars and counts.
   * 返回标签、观测值、误差棒和计数共用的索引顺序。
   */
  order(names: string[], axis: 'order' | 'xOrder' = 'order') {
    const order = this.layout[axis]
    const ranks = new Map(Array.from(new Set(order)).map((v, i) => [v, i]))
    const indices = names.map((_, i) => i)
    const rank = (i: number) => ranks.get(names[i]) ?? ranks.size
    const sorted = ranks.size ? indices.toSorted((a, b) => rank(a) - rank(b)) : indices
    return this.layout.reverse && axis === 'order' ? sorted.toReversed() : sorted
  }
  finish(bottom: number): Figure {
    this.top = bottom + 14
    if (this.bottomLegend.length) this.legend(this.bottomLegend, true)
    const overlap = this.mergedDots
      ? tx(
          '重叠点合并显示，统计量按全部有效观测计算。',
          'Overlapping points share a mark. Statistics include all valid observations.',
        )
      : undefined
    const notes = [...this.notes, overlap, this.layout.note?.trim()].filter((s): s is string => !!s)
    for (const note of notes) {
      for (const row of lines(note, this.width - 76, 18)) {
        this.text(32, this.top + 17, row, 18, 'start')
        this.top += 25
      }
    }
    const height = Math.ceil(this.top + 19)
    if (height > this.width * 4)
      throw new Error(
        tx(
          '标签或分组过多，请减少分组、缩短标签或增加图宽。',
          'Use fewer groups, shorter labels or a wider figure.',
        ),
      )
    return {
      width: this.width,
      height,
      mm: this.mm,
      title: this.title,
      marks: this.marks,
      description: notes.join(' '),
      table: this.table,
    }
  }
}

export function limitGroups(count: number, limit = 24) {
  if (count > limit)
    throw new RangeError(
      tx(
        '当前图形最多显示 {0} 组，请减少分组或先筛选数据。',
        'This plot supports up to {0} groups. Filter the data or select fewer groups.',
        limit,
      ),
    )
}

export function scale(
  low: number,
  high: number,
  settings: {
    min?: number
    max?: number
    count?: number
    zero?: boolean
    integer?: boolean
    padding?: number
  } = {},
) {
  const { min, max, count = 5, integer, padding = 0.07, zero } = settings
  if (zero) {
    low = Math.min(0, low)
    high = Math.max(0, high)
  }
  if (!Number.isFinite(low) || !Number.isFinite(high) || low > high)
    throw new Error(tx('没有有效的绘图范围。', 'No valid plotting range.'))
  if ((min != null && min > low) || (max != null && max < high))
    throw new RangeError(
      tx(
        '轴范围需包含全部数据、零基线（柱图）和误差棒。',
        'Include all data, error bars and the bar baseline in the axis range.',
      ),
    )
  const span = high - low || Math.abs(low) * 0.1 || 1
  const pad = span * (low === high ? 0.5 : padding)
  const left = low - (zero && low === 0 ? 0 : pad)
  const right = high + (zero && high === 0 && low !== 0 ? 0 : pad)
  const delta = ((max ?? right) - (min ?? left)) / count
  const unit = 10 ** Math.floor(Math.log10(delta))
  const raw = ([1, 2, 2.5, 5, 10].find((v) => v * unit >= delta * 0.87) ?? 10) * unit
  const step = integer ? Math.max(1, Math.ceil(raw)) : raw
  if (!(step > 0) || !Number.isFinite(step))
    throw new RangeError(
      tx('数据范围过大或过小，请更换单位。', 'Rescale the values to plot this range.'),
    )
  const lo = min ?? Math.floor(left / step) * step
  const hi = max ?? Math.ceil(right / step) * step
  if (!(hi > lo)) throw new RangeError(tx('请扩大坐标轴范围。', 'Increase the axis range.'))
  const digits = Math.max(0, 1 - Math.floor(Math.log10(step)))
  const ticks: { v: number; label: string }[] = []
  const start = Math.ceil(lo / step - 1e-8)
  for (let i = 0; i < 30; i++) {
    const v = (start + i) * step
    if (v > hi + step * 1e-7) break
    const label = digits > 9 ? String(+v.toPrecision(10)) : String(+v.toFixed(digits))
    if (!ticks.some((t) => t.label === label)) ticks.push({ v, label })
  }
  return { lo, hi, ticks, ratio: (v: number) => (v - lo) / (hi - lo) }
}
type Scale = ReturnType<typeof scale>
export function extent(values: Iterable<number>) {
  let lo = Infinity,
    hi = -Infinity
  for (const v of values) {
    lo = Math.min(v, lo)
    hi = Math.max(v, hi)
  }
  return [lo, hi] as const
}

type Axes = {
  x: string
  y: string
  xs?: Scale
  ys: Scale
  categories?: string[]
  height?: number
  square?: boolean
  topSpace?: number
  hideX?: boolean
}
export function axes(
  p: Paper,
  { x, y, xs, ys, categories = [], height, square, topSpace = 0, hideX = false }: Axes,
) {
  const size = p.width < 630 ? 17 : 20
  const defaultHeight = height ?? Math.max(325, Math.min(535, p.width * 0.425))
  const vertical = !!y && lengthOf(y, 21) <= defaultHeight + 35
  const left =
    Math.max(...ys.ticks.map((t) => lengthOf(t.label, size)), 0) + 37 + (vertical ? 41 : 0)
  const right =
    p.width - Math.max(33, xs ? lengthOf(xs.ticks.at(-1)?.label ?? '', size) / 2 + 12 : 0)
  const headings = y && !vertical ? lines(y, p.width - 68, 20) : []
  headings.forEach((label, i) => p.text(p.width / 2, p.top + 19 + i * 27, label, 20))
  const top = p.top + 24 + topSpace + headings.length * 27
  const w = right - left
  const h = square ? w : defaultHeight
  const bottom = top + h
  if (w < 155)
    throw new Error(
      tx('请增加图宽或缩短坐标标签。', 'Increase the width or shorten the axis labels.'),
    )
  const step = w / Math.max(1, categories.length)
  const X = (v: number) => (xs ? left + xs.ratio(v) * w : left + (v + 0.5) * step)
  const Y = (v: number) => bottom - ys.ratio(v) * h
  p.path(
    pathOf([
      [left, top],
      [left, bottom],
      [right, bottom],
    ]),
  )
  for (const tick of ys.ticks) {
    const py = Y(tick.v)
    p.line([left - 8, py], [left, py])
    p.text(left - 15, py + size * 0.34, tick.label, size, 'end')
  }
  if (vertical) p.text(27, (top + bottom) / 2, y, 21, 'middle', -90)
  let last = bottom
  if (!hideX) {
    const ticks = xs?.ticks ?? categories.map((label, v) => ({ label, v }))
    const tickWidth = xs ? Math.max(44, w / Math.max(1, ticks.length - 1) - 8) : step - 7
    let end = -1
    const rotate =
      !xs && (tickWidth < 39 || categories.some((t) => lengthOf(t, size) > tickWidth * 2.6))
    for (const { v, label } of ticks) {
      const px = X(v)
      if (xs && px - lengthOf(label, size) / 2 < end) continue
      if (!xs && step < size * 1.08 && v % Math.ceil((size * 1.1) / step) !== 0) continue
      p.line([px, bottom], [px, bottom + 8])
      if (rotate) {
        p.text(px + 6, bottom + 16, label, size, 'end', -90)
        last = Math.max(last, bottom + 16 + lengthOf(label, size))
      } else {
        const labels = xs ? [label] : lines(label, Math.max(tickWidth - 7, size * 2), size)
        labels.forEach((t, i) => p.text(px, bottom + 34 + i * 24, t, size))
        last = Math.max(last, bottom + 34 + 24 * (labels.length - 1))
      }
      end = px + lengthOf(label, size) / 2 + 12
    }
  }
  if (x)
    for (const t of lines(x, w, 21)) {
      last += 34
      p.text((left + right) / 2, last, t, 21)
    }
  return { X, Y, step, left, right, top, bottom, w, h, end: last + 10 }
}
