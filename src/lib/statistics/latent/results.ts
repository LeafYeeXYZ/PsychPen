import { tx } from '../../locale.ts'
import { z2p } from '../distribution/z.ts'
import { matrix, quad, type Matrix } from '../matrix.ts'
import { products } from './bootstrap.ts'
import type { Data, Moments, SemInput } from './data.ts'
import { blocks, estimate, type Parameter } from './model.ts'
import type { ModelFit } from './normal.ts'

function confidence(value: number, se: number) {
  const z = se > 0 ? value / se : NaN
  const w = 1.959963984540054 * se
  return [value, se, z, Number.isFinite(z) ? 2 * z2p(-Math.abs(z)) : NaN, value - w, value + w]
}
export function coefficients(fit: ModelFit, { scale, p }: Data, cfa: boolean) {
  const loadings: Matrix = [],
    covariances: Matrix = []
  for (const [g, group] of fit.model.groups.entries()) {
    const { cov, residual } = fit.fits[g]
    for (const t of [...group.loadings, ...group.covariances]) {
      const { i, j, id } = t,
        b = estimate(t, fit.x)
      const loading = t.kind === 'path'
      const factor = loading ? scale[i] / scale[j] : scale[i] * scale[j]
      const se = id < 0 ? 0 : Math.sqrt(fit.vcov[id][id]) * factor
      const inference = confidence(b * factor, se).slice(0, 4)
      if (loading)
        loadings.push([
          g + 1,
          j + 1 - (cfa ? p : 0),
          i + 1,
          ...inference,
          b * Math.sqrt(Math.abs(cov[j][j]) / cov[i][i]),
        ])
      else {
        const std = b / Math.sqrt(residual[i][i] * residual[j][j])
        covariances.push(
          cfa ? [g + 1, i - p + 1, j - p + 1, std] : [g + 1, i + 1, j + 1, ...inference, std],
        )
      }
    }
  }
  return { loadings, covariances }
}

export function measurementQuality(
  fit: ModelFit,
  sizes: number[],
  samples: Moments[],
  loadings: Matrix,
) {
  const quality: Matrix = [],
    htmt: Matrix = []
  const itemGroups = blocks(sizes)
  for (const [g, sample] of samples.entries()) {
    const { cov } = sample
    const abs = (i: number, j: number) => Math.abs(cov[i][j]) / Math.sqrt(cov[i][i] * cov[j][j])
    const mono = itemGroups.map((items, f) => {
      if (fit.proper) {
        const lambda = loadings.filter((r) => r[0] === g + 1 && r[1] === f + 1).map((r) => r[7])
        const numerator = lambda.reduce((s, l) => s + l, 0) ** 2
        const squared = lambda.reduce((s, l) => s + l ** 2, 0)
        quality.push([
          g + 1,
          f + 1,
          numerator / (numerator + lambda.length - squared),
          squared / lambda.length,
          Number(lambda.some((l) => l < 0)),
        ])
      }
      let sum = 0
      for (const i of items) for (const j of items) if (i > j) sum += abs(i, j)
      return (sum * 2) / (items.length * (items.length - 1))
    })
    for (let a = 0; a < itemGroups.length; a++)
      for (let b = a + 1; b < itemGroups.length; b++) {
        let sum = 0
        for (const i of itemGroups[a]) for (const j of itemGroups[b]) sum += abs(i, j)
        const denom = itemGroups[a].length * itemGroups[b].length * Math.sqrt(mono[a] * mono[b])
        htmt.push([g + 1, a + 1, b + 1, denom > 0 ? sum / denom : NaN])
      }
  }
  return { quality, htmt }
}

export function meanDifferences(fit: ModelFit, data: Data) {
  if (!fit.proper) return []
  const values = fit.model.groups.flatMap((group, g) =>
    group.means.map(({ id, i }, f) => {
      const factor = data.scale[i]
      return [g + 1, f + 1, ...confidence(fit.x[id] * factor, Math.sqrt(fit.vcov[id][id]) * factor)]
    }),
  )
  return values.every((row) => Number.isFinite(row[3]) && row[3] > 0) ? values : []
}

export function pathResults(input: SemInput, fit: ModelFit, data: Data) {
  const { scale } = data,
    { vcov } = fit
  const paths: Matrix = [],
    effects: Matrix = [],
    r2: Matrix = [],
    diff: Matrix = []
  const multiplier = ({ i, j }: Parameter) => scale[i] / scale[j]
  const value = (a: Parameter) => fit.x[a.id] * multiplier(a)
  const covariance = (a: Parameter, b: Parameter) =>
    vcov[a.id][b.id] * multiplier(a) * multiplier(b)
  for (const [g, group] of fit.model.groups.entries()) {
    const { cov, residual } = fit.fits[g],
      terms = group.paths
    const b = terms.map(value),
      v = matrix(b.length, b.length, (i, j) => covariance(terms[i], terms[j]))
    const beta = terms.map(({ i, j, id }) => fit.x[id] * Math.sqrt(cov[j][j] / cov[i][i]))
    for (const [k, t] of terms.entries()) {
      if (!(v[k][k] > 0 && Number.isFinite(v[k][k])))
        throw new Error(
          tx(
            '路径参数协方差异常，请检查模型识别和残差相关',
            'Invalid path covariance. Check identification and residual correlations',
          ),
        )
      paths.push([g + 1, k + 1, ...confidence(b[k], Math.sqrt(v[k][k])), beta[k]])
      if (g) {
        const ref = fit.model.groups[0].paths[k]
        const se = Math.sqrt(Math.max(0, v[k][k] + covariance(ref, ref) - 2 * covariance(t, ref)))
        diff.push([g + 1, k + 1, ...confidence(b[k] - value(ref), se)])
      }
    }
    const raw = products(input.effects, b),
      std = products(input.effects, beta)
    for (const [k, contributions] of input.effects.entries()) {
      const gradient = b.map(() => 0)
      for (const term of contributions)
        for (const i of term) gradient[i] += term.reduce((s, j) => (i === j ? s : s * b[j]), 1)
      const se = Math.sqrt(Math.max(0, quad(gradient, v)))
      effects.push([g + 1, k + 1, ...confidence(raw[k], se), std[k]])
    }
    const outcomes = new Set(terms.map((t) => t.i))
    for (let i = 0; i < cov.length; i++)
      if (i < group.loadings.length || outcomes.has(i))
        r2.push([g + 1, i + 1, 1 - residual[i][i] / cov[i][i]])
  }
  return { paths, effects, r2, diff }
}
