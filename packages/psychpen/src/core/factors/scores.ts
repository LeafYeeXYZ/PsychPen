import { tx } from '../../locale.ts'
import { multiply, spd, transpose, zeros, type Matrix } from '../matrix.ts'
import { columnStats, MIN_NORMAL, scaleForCorrelation } from '../moments.ts'
import { density, ordinalColumn } from '../ordinal.ts'
import type { FactorInput } from './index.ts'

export function itemDiagnostics(load: Matrix, cutoff = 0.3) {
  return load.map((row) => {
    let first = 0,
      second = -1,
      squares = 0,
      fourth = 0
    for (let j = 0; j < row.length; j++) {
      const x = row[j] ** 2
      squares += x
      fourth += x * x
      if (j === 0) continue
      if (x > row[first] ** 2) {
        second = first
        first = j
      } else if (second < 0 || x > row[second] ** 2) second = j
    }
    return {
      complexity: squares ** 2 / fourth,
      primary: first + 1,
      secondary: second < 0 ? null : second + 1,
      primaryLoading: row[first],
      secondaryLoading: second < 0 ? null : row[second],
      gap: second < 0 ? null : Math.abs(row[first]) - Math.abs(row[second]),
      crossLoading: second >= 0 && Math.abs(row[second]) >= cutoff,
    }
  })
}

function bartlett(load: Matrix, h: number[]) {
  if (h.some((v) => !(v < 1)))
    throw new RangeError(
      tx('Bartlett 得分要求独特性为正', 'Bartlett scores require positive uniquenesses'),
    )
  const weighted = load.map((row, i) => row.map((v) => v / (1 - h[i])))
  return multiply(weighted, spd(multiply(transpose(load), weighted)).inverse)
}

function standardized(column: Float64Array) {
  let values: ArrayLike<number> = column
  let { offset, squares } = columnStats(values)
  if (!(squares >= MIN_NORMAL && Number.isFinite(squares))) {
    const scaled = scaleForCorrelation(column)
    if (!scaled) throw new RangeError(tx('请检查题目变异', 'Check item variance'))
    values = scaled
    ;({ offset, squares } = columnStats(values))
  }
  const sd = Math.sqrt(squares / (values.length - 1))
  return Float64Array.from(values, (x) => (x - values[0] - offset) / sd)
}

function responseMeans(column: Float64Array) {
  const { codes, counts, thresholds } = ordinalColumn(column)
  const heights = [0, ...thresholds.map(density), 0]
  const means = counts.map((count, i) => (heights[i] - heights[i + 1]) * (column.length / count))
  return Float64Array.from(codes, (code) => means[code])
}

export function factorScores(
  input: FactorInput,
  inverse: Matrix,
  load: Matrix,
  structure: Matrix,
  h: number[],
) {
  const weights = input.scores === 'bartlett' ? bartlett(load, h) : multiply(inverse, structure)
  const { columns, ordinal } = input
  const k = load[0].length
  const values = zeros(columns[0].length, k)
  for (let i = 0; i < columns.length; i++) {
    const x =
      ordinal || input.ordinalItems?.includes(i)
        ? responseMeans(columns[i])
        : standardized(columns[i])
    for (let j = 0; j < x.length; j++)
      for (let f = 0; f < k; f++) values[j][f] += x[j] * weights[i][f]
  }
  return { weights, values }
}
