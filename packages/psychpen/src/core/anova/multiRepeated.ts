import { sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { f2p } from '../distribution/index.ts'
import { product } from '../qr.ts'
import { basis, dot } from './contrasts.ts'
import type { Design, Fixed } from './design.ts'
import { corrections, sphereTest } from './sphericity.ts'

export function scores(model: Design, weights: number[]) {
  const values = new Float64Array(model.n)
  for (const [j, weight] of weights.entries()) {
    if (!weight) continue
    const col = model.residual[j]
    for (let i = 0; i < values.length; i++) values[i] += col[i] * weight
  }
  return values
}

// Each within-subject term and its between-subject interactions share one residual stratum.
export function stratum(model: Design, test: string[], fixed: Fixed) {
  const rows = basis(model.within, test, fixed)
  const projected = rows.map((row) => scores(model, row))
  const matrix = projected.map((x, i) => projected.map((y, j) => (j <= i ? product(x, y, 0) : 0)))
  for (let i = 0; i < rows.length; i++) for (let j = 0; j < i; j++) matrix[j][i] = matrix[i][j]
  const trace = sum(matrix.map((row, i) => row[i]))
  const errorSS = isNegligibleSS(trace, model.total) ? 0 : trace
  const df2 = model.df * rows.length
  const mse = errorSS / df2
  const sphericity =
    rows.length > 1
      ? sphereTest(
          matrix,
          errorSS,
          model.df,
          model.within.reduce((v, f) => (fixed.has(f.name) ? v : v * f.levels.length), 1),
        )
      : undefined
  const means = rows.map((row) => model.means.map((group) => dot(row, group)))
  return (names: string[], hypothesis: (x: number[]) => number, rank: number) => {
    const df1 = rank * rows.length
    const value = sum(means.map(hypothesis))
    const ss = isNegligibleSS(value, model.total) ? 0 : value
    const ms = ss / df1
    const f = mse > 0 ? ms / mse : NaN
    const p = mse > 0 ? f2p(f, df1, df2) : NaN
    return {
      names,
      ss,
      ms,
      df1,
      df2,
      errorSS,
      mse,
      f,
      p,
      eta: ss / (ss + errorSS),
      sphericity,
      corrections: corrections(sphericity, f, df1, df2),
    }
  }
}
