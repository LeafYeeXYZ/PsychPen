import { likertSummary, meanSummary, sortGroupLabels } from 'psychpen/descriptive'

import type { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow, Variable } from '../../types'
import { completeRows } from '../calculates/groups'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import { pieSlices } from './columns'
import {
  axes,
  extent,
  fills,
  ink,
  lengthOf,
  limitGroups,
  lines,
  numberLabel,
  Paper,
  pathOf,
  scale,
  xy,
  type Point,
} from './paper'
import type { PlotInput } from './schema'

type Options<T extends PlotInput['page']> = Extract<PlotInput, { page: T }>

function checkTrajectorySize(rows: number, measures: number) {
  if (rows * measures > 500_000)
    throw new RangeError(
      tx(
        '个体连线过多，请先筛选被试或减少测量列。',
        'Too many individual lines. Filter participants or select fewer measures.',
      ),
    )
}

function trajectories(
  p: Paper,
  data: DataRow[],
  position: (row: DataRow) => Point[],
  width: number,
  color: string,
) {
  const opacity = Math.max(0.075, Math.min(0.65, 5 / Math.sqrt(data.length)))
  for (let i = 0; i < data.length; i += 100) {
    const stroke = data
      .slice(i, i + 100)
      .map((row) => pathOf(position(row)))
      .join('')
    p.path(stroke, width, color, 'none', '', opacity)
  }
}

export function pairedFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.PAIRED>) {
  const { variables, subject } = opts
  limitGroups(variables.length, 16)
  const data = completeRows(rows, variables, subject ? [subject] : [])
  checkTrajectorySize(data.length, variables.length)
  if (subject && new Set(data.map((row) => String(row[subject]))).size !== data.length)
    throw new Error(
      tx(
        '被试编号重复。请确保每人一行，按测量顺序选择各列。',
        'Duplicate participant IDs. Use one row per person and select measures in order.',
      ),
    )
  const values = variables.map((key) => data.map((row) => numericValue(row[key])))
  const ys = scale(...extent(values.flatMap((col) => extent(col))))
  const a = axes(p, {
    x: opts.xLabel || '',
    y: opts.yLabel || tx('数值', 'Value'),
    categories: variables,
    ys,
  })
  trajectories(
    p,
    data,
    (row) => variables.map((key, i) => [a.X(i), a.Y(numericValue(row[key]))]),
    1.4,
    ink,
  )
  p.table = [[tx('测量', 'Measure'), 'n', 'M', 'SD']]
  const means = values.map((col, i) => {
    p.dots(
      col.map((v) => [a.X(i), a.Y(v)]),
      0,
      2.6,
      false,
      0.42,
    )
    const { n, mean, sd } = meanSummary(col)
    p.table.push([
      variables[i],
      String(n),
      numberLabel(mean, p.digits),
      sd === undefined ? '—' : numberLabel(sd, p.digits),
    ])
    return [a.X(i), a.Y(mean)] as Point
  })
  p.path(pathOf(means), 7, '#fff')
  p.path(pathOf(means), 3.3)
  means.forEach((q) => p.dot(q, 0, 6))
  p.notes.push(
    'n = ' +
      data.length +
      ' · ' +
      tx(
        '仅纳入完整配对。细线连接同一被试，粗线连接各时点均值。',
        'Complete pairs only. Thin lines connect each participant’s observations. The thick line connects means.',
      ),
  )
  if (subject) p.notes.push(tx('按 {0} 核对唯一编号。', 'Unique IDs checked using {0}.', subject))
  return p.finish(a.end)
}

export function parallelFigure(
  p: Paper,
  rows: DataRow[],
  cols: Variable[],
  opts: Options<typeof P.PARALLEL_LINE_PLOT>,
) {
  const { variables, labels, lineWidth = 2, lineColor = ink } = opts
  limitGroups(variables.length, Math.max(2, Math.floor((p.width - 90) / 90) + 1))
  const data = completeRows(rows, [], variables)
  checkTrajectorySize(data.length, variables.length)
  const step = (p.width - 144) / (variables.length - 1)
  const height = Math.min(540, Math.max(370, p.width * 0.48))
  const top = p.top + 15,
    bottom = top + height
  let last = bottom
  p.table = [[tx('变量', 'Variable'), tx('刻度', 'Ticks')]]
  const axesData = variables.map((key, i) => {
    const x = 72 + i * step
    const numeric = cols.find((c) => c.name === key)?.type === '等距或等比数据'
    const values = numeric
      ? scale(...extent(data.map((row) => numericValue(row[key]))), { count: 4 })
      : undefined
    const categories = values
      ? []
      : sortGroupLabels(
          new Set(data.map((row) => String(row[key]))),
          data.every((row) => typeof row[key] === 'number'),
        )
    limitGroups(categories.length, Math.floor(height / 27))
    const ticks = values?.ticks ?? categories.map((label, v) => ({ label, v }))
    const y = (v: number) =>
      bottom -
      height *
        (values ? values.ratio(v) : categories.length === 1 ? 0.5 : v / (categories.length - 1))
    const title = labels?.[i] ?? key
    p.table.push([title, ticks.map((tick) => tick.label).join(', ')])
    return { x, y, key, values, categories, ticks, title }
  })
  trajectories(
    p,
    data,
    (row) =>
      axesData.map(({ x, y, key, values, categories }) => [
        x,
        y(values ? numericValue(row[key]) : categories.indexOf(String(row[key]))),
      ]),
    lineWidth,
    lineColor,
  )
  axesData.forEach(({ x, y, ticks, title }, i) => {
    p.line([x, top], [x, bottom])
    for (const tick of ticks) {
      const py = y(tick.v)
      const w = lengthOf(tick.label, 15)
      if (w > Math.min(i ? step - 19 : 55, step - 19))
        throw new Error(
          tx(
            '刻度过长，请缩短分类标签或选择更少变量。',
            'Shorten tick labels or use fewer variables.',
          ),
        )
      p.rect(x - w - 14, py - 11, w + 5, 21, '#fff', 0)
      p.text(x - 11, py + 5, tick.label, 15, 'end')
      p.line([x - 6, py], [x, py])
    }
    lines(title, Math.min(step - 20, 115), 18).forEach((s, k) => {
      p.text(x, bottom + 40 + 24 * k, s, 18)
      last = Math.max(last, bottom + 40 + 24 * k)
    })
  })
  p.notes.push(
    'n = ' +
      data.length +
      ' · ' +
      tx(
        '各轴独立取值，每条线代表一条完整记录。',
        'Axes use separate scales. Each line represents a complete observation.',
      ),
  )
  return p.finish(last)
}

export function pieFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.BASIC_PIE_PLOT>) {
  const all = pieSlices(rows, opts.variable, opts.labels)
  const source = opts.labels?.length ? pieSlices(rows, opts.variable) : all
  const slices = p.order(source.map((s) => s.name)).map((i) => all[i])
  limitGroups(slices.length, 8)
  const n = slices.reduce((sum, s) => sum + s.value, 0)
  const r = Math.min(187, p.width * 0.32)
  const cx = p.width / 2,
    cy = p.top + r + 5
  const position = (t: number): Point => [
    cx + r * Math.sin(t * Math.PI * 2),
    cy - r * Math.cos(t * Math.PI * 2),
  ]
  let t = 0
  p.table = [[opts.variable, tx('频数', 'Count'), '%']]
  const entries = slices.map(({ name, value }, i) => {
    const percent = numberLabel((value / n) * 100, p.digits) + '%'
    const next = t + value / n
    const arc = 'A' + r + ' ' + r + ' 0 0 1 '
    p.path(
      'M' +
        xy([cx, cy]) +
        'L' +
        xy(position(t)) +
        arc +
        xy(position((t + next) / 2)) +
        arc +
        xy(position(next)) +
        'Z',
      1.7,
      ink,
      fills[i],
    )
    t = next
    p.table.push([name, String(value), percent])
    const amount =
      opts.label === 'percent'
        ? percent
        : opts.label === 'count'
          ? String(value)
          : value + ' (' + percent + ')'
    return { label: name + ' ' + amount, index: i, kind: 'bar' as const }
  })
  p.notes.push(
    opts.variable +
      ' · n = ' +
      n +
      ' · ' +
      tx('从正上方顺时针按图例顺序排列。', 'Slices follow the key clockwise from the top.'),
  )
  p.top = cy + r + 32
  p.legend(entries, true)
  return p.finish(p.top - 12)
}

export function forestFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.FOREST>) {
  const { group, estimate, lower, upper, reference = 0 } = opts
  const complete = completeRows(rows, [estimate, lower, upper], [group])
  limitGroups(complete.length, 40)
  const data = complete.map((row) => {
    const low = numericValue(row[lower]),
      high = numericValue(row[upper]),
      b = numericValue(row[estimate])
    const name = String(row[group])
    if (high < low)
      throw new Error(
        tx(
          '「{0}」的区间上限小于下限。',
          'The upper limit is below the lower limit for {0}.',
          name,
        ),
      )
    return { name, low, high, b }
  })
  return intervalFigure(
    p,
    data,
    [group, estimate, lower, upper],
    opts.xLabel || estimate,
    reference,
  )
}

export function intervalFigure(
  p: Paper,
  valuesIn: { name: string; b: number; low: number; high: number }[],
  headers: string[],
  axis: string,
  reference: number,
) {
  const data = p.order(valuesIn.map((v) => v.name)).map((i) => {
    const v = valuesIn[i]
    return { ...v, display: [v.b, v.low, v.high].map((n) => numberLabel(n, p.digits, true)) }
  })
  limitGroups(data.length, 40)
  const xs = scale(...extent([reference, ...data.flatMap((e) => [e.low, e.high, e.b])]), {
    count: 4,
  })
  const left = Math.min(p.width * 0.26, Math.max(...data.map((e) => lengthOf(e.name, 18))) + 50)
  const values = data.map(({ display: [b, low, high] }) => b + ' [' + low + ', ' + high + ']')
  const col = Math.max(...values.map((v) => lengthOf(v, 16))) + 44
  const stacked = p.width - left - col < 230
  const width = p.width - left - (stacked ? 42 : col)
  const X = (v: number) => left + xs.ratio(v) * width
  const start = p.top + 5
  let y = start
  p.table = [headers]
  const centers = data.map(({ name, display }, i) => {
    p.table.push([name, ...display])
    const linesOfText = lines(name, left - 40, 18)
    const center = y + linesOfText.length * 12 + 9
    linesOfText.forEach((line, k) => p.text(left - 18, y + 27 + k * 24, line, 18, 'end'))
    y += linesOfText.length * 24 + 20
    if (stacked) {
      p.text(left, y + 7, values[i], Math.min(16, width / lengthOf(values[i], 1)), 'start')
      y += 27
    } else p.text(p.width - 24, center + 6, values[i], 16, 'end')
    return center
  })
  for (const [i, { b, low, high }] of data.entries()) {
    const row = centers[i]
    p.line([X(low), row], [X(high), row], 2.2)
    for (const v of [low, high]) p.line([X(v), row - 6], [X(v), row + 6])
    p.dot([X(b), row], 0, 6)
    if (stacked) p.line([X(reference), row - 17], [X(reference), row + 17], 1.6, '5 4')
  }
  if (!stacked) p.line([X(reference), start], [X(reference), y], 1.6, '7 5')
  p.line([left, y], [left + width, y])
  let boundary = 0
  xs.ticks.forEach((t) => {
    const x = X(t.v),
      w = lengthOf(t.label, 17)
    if (x - w / 2 < boundary) return
    p.line([x, y], [x, y + 7])
    p.text(x, y + 29, t.label, 17)
    boundary = x + w / 2 + 10
  })
  y += 32
  for (const line of lines(axis, width, 20)) {
    y += 29
    p.text(left + width / 2, y, line, 20)
  }
  p.notes.push(
    tx(
      '虚线标出参照值 {0}，横线连接区间上下限。',
      'Dashed reference at {0}. Horizontal lines show interval limits.',
      reference,
    ),
  )
  return p.finish(y + 5)
}

export function likertFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.LIKERT>) {
  const { first = 1, levels = 5 } = opts
  const order = p.layout.reverse ? opts.variables.toReversed() : opts.variables
  limitGroups(order.length, 32)
  const data = order.map((name) => {
    const values = rows.flatMap((row) => (row[name] == null ? [] : [row[name]]))
    if (values.some((v) => typeof v === 'string' && !v.trim()))
      throw new Error(tx('「{0}」含空白分值。', 'Blank score in {0}.', name))
    const segments = likertSummary(values.map(Number), first, levels)
    return { name, n: values.length, segments }
  })
  const colors = Array.from({ length: levels }, (_, i) => {
    const v = Math.round(50 + (188 * i) / (levels - 1))
    return 'rgb(' + v + ',' + v + ',' + v + ')'
  })
  p.legend(colors.map((color, i) => ({ label: String(i + first), color, kind: 'bar', index: i })))
  const margin = Math.min(230, p.width * 0.27)
  const width = p.width - margin - 44
  const X = (v: number) => margin + (width * (v + 1)) / 2
  let y = p.top + 14
  p.table = [[tx('题目', 'Item'), 'n', ...colors.map((_, i) => String(first + i) + ' (%)')]]
  for (const { name, n, segments } of data) {
    const labels = lines(name + ' (n = ' + n + ')', margin - 42, 16)
    const cy = y + Math.max(labels.length * 11, 18)
    labels.forEach((label, i) =>
      p.text(margin - 14, cy + (i - (labels.length - 1) / 2) * 22 + 5, label, 16, 'end'),
    )
    const percents = segments.map(({ proportion }) => numberLabel(proportion * 100, p.digits, true))
    p.line([X(0), y - 7], [X(0), cy - 16], 1.3, '4 5', '#707070')
    p.line([X(0), cy + 16], [X(0), cy + 25], 1.3, '4 5', '#707070')
    p.table.push([name, String(n), ...percents])
    segments.forEach(({ from, to, count }, i) => {
      if (!count) return
      const w = X(to) - X(from)
      p.rect(X(from), cy - 15, w, 30, colors[i], 1, '#fff')
      if (w > lengthOf(percents[i], 14) + 9)
        p.text(
          X((from + to) / 2),
          cy + 5,
          percents[i],
          14,
          'middle',
          0,
          i / (levels - 1) < 0.44 ? 'white' : ink,
        )
    })
    y += Math.max(labels.length * 22, 36) + 12
  }
  p.line([X(0), y - 12], [X(0), y], 1.3, '4 5', '#707070')
  p.line([X(-1), y], [X(1), y])
  for (const t of [-1, -0.5, 0, 0.5, 1]) {
    p.line([X(t), y], [X(t), y + 7])
    p.text(X(t), y + 28, Math.abs(t) * 100 + '%', 16)
  }
  p.notes.push(
    tx(
      '每题按有效回答计算百分比，等级由左至右递增。窄段的数值见数据表。',
      'Percentages use valid responses for each item. Scores increase from left to right. See the table for narrow segments.',
    ),
  )
  if (levels % 2) p.notes.push(tx('中间等级跨零线居中。', 'The middle level is centered at zero.'))
  return p.finish(y + 34)
}
