import { dot, multiply, quad, spd, zeros } from '../matrix.ts'
import type { SemFit } from './advanced.ts'
import type { MeasurementOptions } from './measurement.ts'
import type { MeasurementValidity } from './validity.ts'

function ratios(fit: SemFit, names: string[], blocks: number[][]) {
  const { implied, residuals } = fit.diagnostics
  const sample = (i: number, j: number) => implied[i][j] + residuals[i][j]
  const sd = implied.map((_, i) => Math.sqrt(sample(i, i)))
  const abs = (i: number, j: number) => Math.abs(sample(i, j)) / (sd[i] * sd[j])
  const within = blocks.map((block) => {
    let sum = 0
    for (const i of block) for (const j of block) if (i > j) sum += abs(i, j)
    return (2 * sum) / (block.length * (block.length - 1))
  })
  const result: MeasurementValidity['htmt'] = []
  for (const [f, a] of blocks.entries())
    for (let g = f + 1; g < blocks.length; g++) {
      const b = blocks[g]
      let sum = 0
      for (const i of a) for (const j of b) sum += abs(i, j)
      const d = a.length * b.length * Math.sqrt(within[f] * within[g])
      result.push({ first: names[f], second: names[g], estimate: d > 0 ? sum / d : NaN })
    }
  return result
}

export function indices(options: MeasurementOptions, fit: SemFit): MeasurementValidity {
  const { kind, factors, general = 'G' } = options
  const {
    variables,
    diagnostics: { implied },
  } = fit
  const simple = kind === 'cfa' || kind === 'secondOrder'
  const bifactor = kind === 'bifactor'
  const ordered = fit.estimator === 'WLSMV'
  const names = Object.keys(factors)
  const all = variables.map((_, i) => i)
  const blocks = names.map((name) => factors[name].map((v) => variables.indexOf(v)))
  const g = names.length
  const latent = bifactor || kind === 'secondOrder' ? [...names, general] : names
  // The templates keep methods orthogonal to traits. Exclude them from the signal
  // while retaining their contribution to the full model-implied denominator.
  const load = zeros(all.length, latent.length)
  const phi = zeros(latent.length)
  const paths = Array<number>(g).fill(0)
  for (const { lhs, op, rhs, estimate } of fit.parameters) {
    const f = latent.indexOf(lhs)
    if (f < 0) continue
    if (op === '=~') load[variables.indexOf(rhs)][f] = estimate
    if (op === '~') paths[f] = estimate
    if (op === '~~') {
      const j = latent.indexOf(rhs)
      if (j >= 0) phi[f][j] = phi[j][f] = estimate
    }
  }
  if (kind === 'secondOrder') {
    for (const [f, b] of paths.entries()) {
      phi[f][g] = phi[g][f] = b * phi[g][g]
      for (const [j, a] of paths.entries()) phi[f][j] += a * b * phi[g][g]
    }
  }
  const cross = multiply(load, phi)
  const inv = spd(implied).inverse
  const scale = implied.map((row, i) => 1 / Math.sqrt(row[i]))
  const independent = !options.residuals?.length
  function construct(f: number, standardized: number[]) {
    const fd = Math.sqrt(
      quad(
        cross.map((r) => r[f]),
        inv,
      ) / phi[f][f],
    )
    const info = standardized.reduce((v, l) => v + l ** 2 / (1 - l ** 2), 0)
    const h = independent && (simple || bifactor) ? info / (1 + info) : undefined
    return { name: latent[f], fd, h }
  }
  function score(items: number[], f: number, standardized: boolean) {
    const weights = Array<number>(all.length).fill(0)
    const sums = Array<number>(latent.length).fill(0)
    for (const i of items) {
      weights[i] = standardized ? scale[i] : 1
      for (let j = 0; j < sums.length; j++) sums[j] += weights[i] * load[i][j]
    }
    const variance = quad(weights, implied)
    return {
      cr: quad(sums, phi) / variance,
      share: bifactor ? (sums[f] ** 2 * phi[f][f]) / variance : undefined,
    }
  }
  const total = score(all, g, true)
  const raw = ordered ? undefined : score(all, g, false)
  const loading = (i: number, f: number) => load[i][f] * Math.sqrt(phi[f][f]) * scale[i]
  const result: MeasurementValidity = {
    total: { cr: total.cr, rawCr: raw?.cr },
    factors: blocks.map((block, f) => {
      const lambda = block.map((i) => loading(i, f))
      const sub = score(block, f, true)
      const original = ordered ? undefined : score(block, f, false)
      return {
        ...construct(f, lambda),
        cr: sub.cr,
        rawCr: original?.cr,
        ave: simple ? dot(lambda, lambda) / block.length : undefined,
        omegaHS: sub.share,
        rawOmegaHS: original?.share,
      }
    }),
    htmt: simple ? ratios(fit, names, blocks) : [],
  }
  if (kind === 'secondOrder')
    result.general = construct(
      g,
      paths.map((b, f) => b * Math.sqrt(phi[g][g] / phi[f][f])),
    )
  if (bifactor) {
    const lambda = all.map((i) => loading(i, g))
    const common = all.map((i) => dot(load[i], cross[i]) * scale[i] ** 2)
    const same = blocks.reduce((s, b) => s + b.length * (b.length - 1), 0)
    result.general = {
      ...construct(g, lambda),
      omegaH: total.share,
      rawOmegaH: raw?.share,
      ecv: dot(lambda, lambda) / common.reduce((s, v) => s + v, 0),
      puc: independent ? 1 - same / (all.length * (all.length - 1)) : undefined,
      items: variables.map((item, i) => ({ item, iecv: lambda[i] ** 2 / common[i] })),
    }
  }
  return result
}
