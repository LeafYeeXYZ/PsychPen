import { adjustPValues, type Correction } from '../../distributions.ts'
import { tx } from '../../locale.ts'
import { sum } from '../base.ts'
import { p2t, t2p } from '../distribution/index.ts'
import { product } from '../qr.ts'
import { basis, dot } from './contrasts.ts'
import { grid, type Design, type Fixed } from './design.ts'
import { scores } from './multiRepeated.ts'

export function axes(model: Design, names: string[]) {
  const factors = names.map((name) => model.factors.find((f) => f.name === name))
  if (new Set(names).size !== names.length || factors.some((f) => !f))
    throw new RangeError(tx('请选择不重复的模型因素', 'Select distinct factors from the model'))
  return factors.filter((f) => f !== undefined)
}

// Use the pooled residual covariance of the wide responses, including paired covariances.
export function estimates(model: Design) {
  const { df, counts } = model
  const critical = p2t(0.05, df)
  // Between-subject slices share residual variance for the same within-subject average.
  const variances = new Map<string, number>()
  function estimate(fixed: Fixed) {
    const b = basis(model.groups, [], fixed, true)[0]
    const w = basis(model.within, [], fixed, true)[0]
    const value = dot(
      b,
      model.means.map((row) => dot(row, w)),
    )
    const key = w.join()
    let variance = variances.get(key)
    if (variance === undefined) {
      const residual = scores(model, w)
      variance = product(residual, residual, 0) / df
      variances.set(key, variance)
    }
    const se = Math.sqrt(variance * sum(b.map((v, i) => (v * v) / counts[i])))
    const mean = value + model.origin
    return {
      b,
      w,
      value,
      summary: { mean, se, df, low: mean - critical * se, high: mean + critical * se },
    }
  }
  function marginal(names: string[]) {
    const factors = axes(model, names)
    return grid(factors).map((levels) => {
      const fixed = new Map(names.map((name, i) => [name, levels[i]]))
      return { levels, ...estimate(fixed).summary }
    })
  }
  function compare(names: string[], fixed: Fixed, method: Correction) {
    const factors = axes(model, names)
    const levels = grid(factors)
    if ((levels.length * (levels.length - 1)) / 2 > 10000)
      throw new RangeError(tx('两两比较超过 10000 对', 'Over 10,000 pairwise comparisons'))
    const values = levels.map((row) =>
      estimate(new Map([...fixed, ...names.map((name, i) => [name, row[i]] as const)])),
    )
    const pairs = []
    for (let i = 0; i < values.length; i++)
      for (let j = i + 1; j < values.length; j++) {
        const a = values[i],
          b = values[j]
        const diff = a.value - b.value
        const weights = a.w.map((v, k) => v - b.w[k])
        const paired = a.b.every((v, k) => v === b.b[k])
        const residual = paired ? scores(model, weights) : undefined
        const se = residual
          ? Math.sqrt(
              (product(residual, residual, 0) / df) * sum(a.b.map((v, k) => (v * v) / counts[k])),
            )
          : Math.hypot(a.summary.se, b.summary.se)
        const t = se > 0 ? diff / se : NaN
        pairs.push({
          first: levels[i],
          second: levels[j],
          diff,
          se,
          df,
          t,
          p: se > 0 ? t2p(t, df) : NaN,
          low: diff - critical * se,
          high: diff + critical * se,
        })
      }
    const adjusted = adjustPValues(
      pairs.map((v) => v.p),
      method,
      'valid',
    )
    return pairs.map((v, i) => ({ ...v, adjusted: adjusted[i] }))
  }
  return { marginal, compare }
}
