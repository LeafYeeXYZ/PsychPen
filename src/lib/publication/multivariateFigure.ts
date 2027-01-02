import type { ReportChart } from '../calculates/analysisResult'
import { tx } from '../locale'
import {
  axes,
  extent,
  ink,
  lengthOf,
  numberLabel,
  Paper,
  pathOf,
  scale,
  type Point,
} from '../plots/paper'

const colors = [
  '#176c97',
  '#b44317',
  '#00765b',
  '#844897',
  '#936305',
  '#ad3f67',
  '#395997',
  '#374445',
]
const color = (i: number) => colors[i % colors.length]
const shape = (i: number) => (i + Math.floor(i / colors.length)) % 4
const radius = (u: number, v: number) => Math.max(Math.abs(u), Math.abs(v))
function coordinates(data: number[] | Point[]): data is Point[] {
  return Array.isArray(data[0])
}

export interface CaseMark {
  row: number
  name: string
  position: Point
  values: Point
}

export function clusterScatter({ title, x, y, series }: ReportChart, marks?: CaseMark[]) {
  const p = new Paper(title)
  const groups = series.map(({ name, data, cases = [] }) => ({
    name,
    points: coordinates(data) ? data : [],
    cases,
  }))
  p.legend(
    groups.map(({ name, points }, i) => ({
      label: name + ' · n = ' + points.length,
      kind: 'point',
      index: shape(i),
      color: color(i),
    })),
  )
  const range = (j: number) =>
    scale(...extent(groups.flatMap(({ points }) => points.map((v) => v[j]))))
  const a = axes(p, { x, y, xs: range(0), ys: range(1) })
  p.table = [[tx('行号', 'Row'), tx('类别', 'Cluster'), x, y]]
  for (const [i, { name, points, cases }] of groups.entries()) {
    const index = shape(i)
    p.dotSeries(
      points.length,
      (k) => {
        const [u, v] = points[k]
        const position: Point = [a.X(u), a.Y(v)]
        marks?.push({ row: cases[k], name, position, values: points[k] })
        p.table.push([String(cases[k]), name, numberLabel(u, 4), numberLabel(v, 4)])
        return position
      },
      index,
      5,
      index % 2 === 1,
      0.8,
      undefined,
      color(i),
    )
  }
  return p.finish(a.end)
}

export function dendrogram(
  { title, x, y, companion }: ReportChart,
  { merges, order, cases, clusters }: NonNullable<ReportChart['dendrogram']>,
) {
  const p = new Paper(title)
  const groups = new Map<number, number>()
  const series = companion?.series ?? []
  series.forEach((s, i) => s.cases?.forEach((row) => groups.set(row, i)))
  p.legend(
    series.map(({ name }, i) => ({ label: name, index: shape(i), color: color(i), kind: 'bar' })),
  )
  const labels = order.map((i) => String(cases[i]))
  const ys = scale(0, merges.at(-1)?.height ?? 0, { min: 0 })
  const a = axes(p, { x, y, categories: labels, ys })
  const paths = new Map<number, string[]>()
  const nodes = new Map<number, { point: Point; group: number }>()
  const append = (group: number, points: Point[]) => {
    const parts = paths.get(group) ?? []
    parts.push(pathOf(points))
    paths.set(group, parts)
  }
  order.forEach((leaf, i) => {
    const group = groups.get(cases[leaf]) ?? -1
    nodes.set(-leaf - 1, { point: [a.X(i), a.bottom], group })
  })
  p.table = [[tx('合并', 'Merge'), tx('左支', 'Left'), tx('右支', 'Right'), y]]
  const label = (id: number) => (id < 0 ? String(cases[-id - 1]) : '#' + id)
  // Negative children refer to input rows, positive children to previous merges.
  merges.forEach(({ left, right, height }, i) => {
    const l = nodes.get(left),
      r = nodes.get(right)
    if (!l || !r) throw new Error(tx('无法识别树状图的分支。', 'Invalid dendrogram branch.'))
    const level = a.Y(height)
    const group = l.group === r.group ? l.group : -1
    append(group, [l.point, [l.point[0], level], [r.point[0], level], r.point])
    nodes.set(i + 1, { point: [(l.point[0] + r.point[0]) / 2, level], group })
    p.table.push([label(i + 1), label(left), label(right), numberLabel(height, 4)])
  })
  for (const [group, parts] of paths)
    p.path(
      parts.join(''),
      group < 0 ? 2 : Math.min(2.4, Math.max(0.6, a.step * 0.6)),
      group < 0 ? ink : color(group),
    )
  // A horizontal line cannot separate two merges tied at the same height.
  const cut = cases.length - clusters
  const lower = merges[cut - 1]?.height ?? 0
  const upper = merges[cut].height
  if (upper > lower) {
    const h = (a.Y(lower) + a.Y(upper)) / 2
    p.line([a.left, h], [a.right, h], 1.7, '9 6', '#515151')
  }
  for (let i = 0; i < order.length;) {
    const group = groups.get(cases[order[i]])
    let end = i + 1
    while (end < order.length && groups.get(cases[order[end]]) === group) end++
    if (group != null)
      p.line(
        [a.left + i * a.step, a.bottom - 3],
        [a.left + end * a.step, a.bottom - 3],
        5,
        '',
        color(group),
      )
    i = end
  }
  p.notes.push('n = ' + cases.length + ' · k = ' + clusters)
  return p.finish(a.end)
}

export function biplot(
  { title, x, y, series, vectorLabel = tx('载荷', 'Loadings') }: ReportChart,
  vectors: NonNullable<ReportChart['vectors']>,
) {
  const p = new Paper(title)
  const scores = series[0].data
  if (!coordinates(scores)) throw new Error(tx('缺少成分得分。', 'Missing component scores.'))
  const maxScore = extent(scores.map(([u, v]) => radius(u, v)))[1]
  const maxLoading = extent(vectors.map((v) => radius(v.x, v.y)))[1]
  const factor = (maxScore * 0.75) / maxLoading
  const limits = scale(-maxScore, maxScore, { count: 8 })
  const a = axes(p, { x, y, xs: limits, ys: limits, square: true })
  const origin: Point = [a.X(0), a.Y(0)]
  p.line([a.left, origin[1]], [a.right, origin[1]], 1.3, '6 5', '#909090')
  p.line([origin[0], a.top], [origin[0], a.bottom], 1.3, '6 5', '#909090')
  p.dotSeries(scores.length, (i) => [a.X(scores[i][0]), a.Y(scores[i][1])], 0, 4, false, 0.36)
  const labels: { x: number; y: number; width: number; text: string }[] = []
  p.table = [['#', tx('变量', 'Variable'), 'PC1 ' + vectorLabel, 'PC2 ' + vectorLabel]]
  vectors.forEach((v, i) => {
    const tip: Point = [a.X(v.x * factor), a.Y(v.y * factor)]
    const dx = tip[0] - origin[0],
      dy = tip[1] - origin[1]
    const length = Math.hypot(dx, dy)
    p.table.push([String(i + 1), v.name, numberLabel(v.x, 4), numberLabel(v.y, 4)])
    if (!length) return
    const head = Math.min(length * 0.45, 13)
    const u = (dx / length) * head,
      w = (dy / length) * head
    p.line(origin, tip, 2.4, '', colors[0])
    p.path(
      pathOf([
        tip,
        [tip[0] - u + w * 0.38, tip[1] - w - u * 0.38],
        [tip[0] - u - w * 0.38, tip[1] - w + u * 0.38],
      ]) + 'Z',
      1,
      colors[0],
      colors[0],
    )
    const text = vectors.length > 20 || lengthOf(v.name, 19) > 175 ? '#' + (i + 1) : v.name
    const width = lengthOf(text, 19)
    for (const offset of [0, -22, 22, -44, 44]) {
      const cx = Math.min(
        a.right - width / 2,
        Math.max(a.left + width / 2, tip[0] + Math.sign(dx) * (width / 2 + 9)),
      )
      const cy = tip[1] + (dy / length) * 17 + offset
      if (
        cy < a.top + 12 ||
        cy > a.bottom - 12 ||
        labels.some(
          (l) => Math.abs(l.y - cy) < 22 && Math.abs(l.x - cx) < (l.width + width) / 2 + 5,
        )
      )
        continue
      labels.push({ x: cx, y: cy, width, text })
      break
    }
  })
  for (const label of labels) {
    p.rect(label.x - label.width / 2 - 2, label.y - 10, label.width + 4, 20, 'white', 0, 'none')
    p.text(label.x, label.y + 6, label.text, 19, 'middle', 0, colors[0])
  }
  p.notes.push(
    series[0].name +
      ' · n = ' +
      scores.length +
      '     ' +
      vectorLabel +
      ' × ' +
      String(+factor.toPrecision(5)),
  )
  return p.finish(a.end)
}
