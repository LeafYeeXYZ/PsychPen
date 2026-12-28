import type { PLOTS_SUB_PAGES_LABELS as P } from '../../hooks/useNav'
import type { DataRow } from '../../types'
import { pearsonAnalysis } from '../calculates/analysisReports'
import { spearmanAnalysis } from '../calculates/categoricalReports'
import { numericColumns } from '../calculates/groups'
import { tx } from '../locale'
import type { Cell, ResultTable } from '../publication/table'
import { statistics } from './options'
import { Paper, extent, ink, lengthOf, limitGroups, lines, numberLabel, scale } from './paper'
import type { PlotInput } from './schema'
import { matrixData } from './seriesData'

type Options<T extends PlotInput['page']> = Extract<PlotInput, { page: T }>
interface Tile {
  value: string
  weight: number
}
const empty: Tile = { value: '—', weight: 0 }
const numbered = (labels: string[]) =>
  labels.map((label, i) => '(' + (i + 1) + ') ' + label).join('　')
function heatmap(p: Paper, x: string[], y: string[], tiles: Tile[][], same = false) {
  limitGroups(x.length, 20)
  limitGroups(y.length, 30)
  const compact = p.width < 640 && x.length > 6
  const size = compact ? 15 : x.length <= 4 && p.width >= 750 ? 20 : 16
  const needed = Math.max(
    52,
    ...tiles.flat().map((t) => lengthOf(t.value, size) + (compact ? 10 : 14)),
  )
  const marginY = Math.max(...y.map((label) => lengthOf(label, 18))) + 34
  const namedY = marginY < Math.min(200, p.width * 0.25) && !(same && compact && marginY > 72)
  const margin = namedY ? marginY : 62
  const gutter = compact ? 14 : 23
  const cols = Math.min(x.length, Math.floor((p.width - margin - gutter) / needed))
  if (cols < 1)
    throw new Error(
      tx('请增加图宽或减少小数位数。', 'Increase width or reduce the decimal places.'),
    )
  const width = Math.min(
    Math.max(needed, x.length <= 4 ? 155 : 122),
    (p.width - margin - gutter) / cols,
  )
  const namedX = x.every((label) => lengthOf(label, 18) < width - 6)
  const panels = Math.ceil(x.length / cols)
  const triangular = same && panels > 1
  const visibleRows = panels * y.length - (triangular ? (cols * panels * (panels - 1)) / 2 : 0)
  if (same) {
    if (!namedX || !namedY) p.notes.unshift(numbered(x))
  } else {
    if (!namedY) p.notes.unshift(tx('行', 'Rows') + ' · ' + numbered(y))
    if (!namedX) p.notes.unshift(tx('列', 'Columns') + ' · ' + numbered(x))
  }
  const noteRows = [...p.notes, p.layout.note ?? ''].reduce(
    (sum, note) => sum + lines(note, p.width - 76, 18).length,
    0,
  )
  const available = p.width * 4 - p.top - 80 - 48 * (panels - 1) - noteRows * 25
  const height = Math.max(24, Math.min(width, y.length < 5 ? 86 : 72, available / visibleRows))
  const start = (p.width - margin - width * cols) / 2 + margin
  let pos = p.top + 35
  for (let offset = 0; offset < x.length; offset += cols) {
    if (offset > 0) pos += 48
    const firstRow = triangular ? offset : 0
    const end = Math.min(offset + cols, x.length)
    for (let j = offset; j < end; j++) {
      p.text(start + (j - offset + 0.5) * width, pos - 12, namedX ? x[j] : String(j + 1), 18)
    }
    tiles.forEach((row, i) => {
      if (i < firstRow) return
      const cy = pos + height * (i - firstRow + 0.5) + 6
      p.text(start - 14, cy, namedY ? y[i] : String(i + 1), 18, 'end')
      for (let j = offset; j < end; j++) {
        if (triangular && j > i) break
        const tile = row[j]
        const grey = Math.round(248 - 201 * tile.weight)
        const color = 'rgb(' + grey + ',' + grey + ',' + grey + ')'
        const left = start + (j - offset) * width
        p.rect(left, pos + (i - firstRow) * height, width, height, color, 1.6, 'white')
        p.text(left + width / 2, cy, tile.value, size, 'middle', 0, grey < 122 ? 'white' : ink)
      }
    })
    pos += (y.length - firstRow) * height
  }
  return p.finish(pos + 5)
}

function value(cell: Cell | undefined) {
  if (typeof cell === 'number') return cell
  if (cell && typeof cell === 'object' && 'value' in cell) return cell.value
  return undefined
}

export function correlationTable(
  p: Paper,
  pairs: ResultTable,
  variables: string[],
  method: 'pearson' | 'spearman',
  adjusted: boolean,
) {
  const order = p.layout.reverse ? variables.toReversed() : variables
  const tiles = order.map((_, i) =>
    order.map((_name, j) => (i === j ? { value: '1', weight: 1 } : empty)),
  )
  const symbol = method === 'pearson' ? 'Pearson r' : 'Spearman ρ'
  const digits = p.layout.digits ?? 3
  p.table = [
    [
      tx('变量 A', 'Variable A'),
      tx('变量 B', 'Variable B'),
      symbol,
      (pairs.correction ?? '') + ' p',
    ],
  ]
  for (const row of pairs.rows) {
    const [a, b] = row
    if (typeof a !== 'string' || typeof b !== 'string') continue
    const i = order.indexOf(a),
      j = order.indexOf(b)
    const r = value(row[2]),
      probability = value(adjusted ? row.at(-1) : row[method === 'pearson' ? 6 : 3])
    if (i < 0 || j < 0 || r == null) continue
    const label = numberLabel(r, digits, true)
    const star = probability != null && probability < 0.05 ? '*' : ''
    tiles[i][j] = tiles[j][i] = { value: label + star, weight: Math.min(1, Math.abs(r)) }
    p.table.push([
      a,
      b,
      label,
      probability == null ? '—' : numberLabel(probability, Math.max(3, digits)),
    ])
  }
  p.notes.push(
    symbol +
      ' · ' +
      tx(
        '完整记录 n = {0}。颜色越深，相关的绝对值越大。',
        'n = {0} complete cases. Darker cells show larger absolute correlations.',
        pairs.n ?? 0,
      ),
  )
  p.notes.push('* p < .05 · ' + (pairs.correction ?? ''))
  return heatmap(p, order, order, tiles, true)
}

export function correlationFigure(
  p: Paper,
  rows: DataRow[],
  opts: Options<typeof P.CORRELATION_MAP>,
) {
  const { variables, method = 'pearson', correction = 'none' } = opts
  const { tables } =
    method === 'spearman'
      ? spearmanAnalysis(rows, { variables, correction })
      : pearsonAnalysis(rows, { variable: variables, alpha: 0.05, correction })
  const pairs = tables.find((t) => t.id === 'pairs')
  if (!pairs) throw new Error(tx('缺少逐对检验结果。', 'Pairwise tests are missing.'))
  return correlationTable(p, pairs, variables, method, correction !== 'none')
}

export function matrixFigure(p: Paper, rows: DataRow[], opts: Options<typeof P.MATRIX_MAP>) {
  const { xVar, yVar, zVar, statistic = 'mean' } = opts
  const { x, y, z } = matrixData(rows, xVar, yVar, zVar, statistic)
  limitGroups(x.length, 20)
  limitGroups(y.length, 30)
  const [lo, hi] = extent(z.map((pt) => pt[2]))
  const cells = y.map(() => x.map(() => empty))
  const stat = statistics()[statistic]
  const xName = opts.xLabel || xVar,
    yName = opts.yLabel || yVar
  p.table = [[xName, yName, zVar + ' · ' + stat]]
  for (const [i, j, v] of z) {
    const label = numberLabel(v, p.digits, statistic !== 'count')
    cells[j][i] = { value: label, weight: hi === lo ? 0.4 : (v - lo) / (hi - lo) }
  }
  const horizontal = p.order(x, 'xOrder'),
    vertical = p.order(y)
  for (const j of vertical)
    for (const i of horizontal) p.table.push([x[i], y[j], cells[j][i].value])
  const n = rows.filter(
    (row) => row[xVar] !== undefined && row[yVar] !== undefined && typeof row[zVar] === 'number',
  ).length
  p.notes.push(
    tx('列为 {0}，行为 {1}。', 'Columns show {0} and rows show {1}.', xName, yName) +
      ' ' +
      zVar +
      ' · ' +
      stat +
      ' · n = ' +
      n,
  )
  p.notes.push(
    tx(
      '颜色越深，数值越大。横线表示无有效观测。',
      'Darker cells show larger values. Dashes indicate no valid observations.',
    ),
  )
  return heatmap(
    p,
    horizontal.map((i) => x[i]),
    vertical.map((j) => y[j]),
    vertical.map((j) => horizontal.map((i) => cells[j][i])),
  )
}

export function scatterMatrixFigure(
  p: Paper,
  rows: DataRow[],
  opts: Options<typeof P.SCATTER_MATRIX>,
) {
  const names = p.layout.reverse ? opts.variables.toReversed() : opts.variables
  const data = numericColumns(rows, names)
  const count = data[0].length
  const scales = data.map((col) => scale(...extent(col), { count: 3 }))
  const side = (p.width - 64) / names.length
  const size = Math.min(20, side / 6.6)
  let indexed = false
  p.table = [[tx('变量', 'Variable'), tx('最小值', 'Minimum'), tx('最大值', 'Maximum')]]
  for (let i = 0; i < names.length; i++) {
    const top = p.top + i * side
    const y = scales[i]
    const [low, high] = extent(data[i])
    p.table.push([names[i], numberLabel(low, p.digits), numberLabel(high, p.digits)])
    for (let j = 0; j < names.length; j++) {
      const left = 32 + j * side
      const x = scales[j]
      p.rect(left, top, side, side, i === j ? '#f5f5f5' : 'white', 1, '#777')
      if (i === j) {
        const name = lines(names[i], side - 32, size)
        const range = numberLabel(low, p.digits) + ' – ' + numberLabel(high, p.digits)
        const fits = name.length * size * 1.3 + 40 < side && lengthOf(range, 14) < side - 12
        const labels = fits ? name : [String(i + 1)]
        if (!fits) indexed = true
        labels.forEach((t, k) =>
          p.text(
            left + side / 2,
            top + side / 2 + (k - (labels.length - 1) / 2) * size * 1.25,
            t,
            size,
          ),
        )
        if (fits)
          p.text(left + side / 2, top + side / 2 + labels.length * size * 0.6 + 14, range, 14)
      } else {
        p.dotSeries(
          count,
          (k) => [left + x.ratio(data[j][k]) * side, top + (1 - y.ratio(data[i][k])) * side],
          0,
          Math.min(3, side * 0.016),
          false,
          0.62,
          count * names.length * (names.length - 1) > 80_000,
        )
      }
    }
  }
  if (indexed)
    p.notes.push(
      names
        .map((v, i) => '(' + (i + 1) + ') ' + v + ' [' + p.table[i + 1].slice(1).join(', ') + ']')
        .join('　'),
    )
  p.notes.push(
    tx(
      '完整记录 n = {0}。列为横轴，行为纵轴。对角线列出观测范围。',
      'n = {0} complete cases. Columns are X, rows are Y. Diagonal labels give observed ranges.',
      count,
    ),
  )
  return p.finish(p.top + names.length * side)
}
