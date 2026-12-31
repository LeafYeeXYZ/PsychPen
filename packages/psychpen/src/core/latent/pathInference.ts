import { c2p } from '../distribution/c.ts'
import { z2p } from '../distribution/z.ts'
import { positive, quad, symmetric, type Matrix } from '../matrix.ts'
import type { Data, Edge, SemInput } from './data.ts'
import type { Parameter } from './model.ts'
import type { ModelFit } from './normal.ts'

export function confidence(value: number, se: number) {
  const z = se > 0 ? value / se : NaN
  const w = 1.959963984540054 * se
  return [value, se, z, Number.isFinite(z) ? 2 * z2p(-Math.abs(z)) : NaN, value - w, value + w]
}

export function pathRow(g: number, k: number, value: number, se: number, beta: number) {
  const [estimate, error, z, p, low, high] = confidence(value, se)
  return [g + 1, k + 1, estimate, error, z, p, low, high, beta]
}

export type EffectGradient = { raw: number[]; std: number[] }

function standardError(gradient: number[], vcov: Matrix) {
  let variance = 0
  for (let i = 0; i < gradient.length; i++) {
    if (gradient[i] === 0) continue
    const row = vcov[i]
    let sum = gradient[i] * row[i]
    for (let j = 0; j < i; j++) sum += 2 * gradient[j] * row[j]
    variance += gradient[i] * sum
  }
  return Math.sqrt(Math.max(0, variance))
}

function standardized(value: number, gradient: number[], vcov: Matrix) {
  const error = standardError(gradient, vcov)
  const margin = 1.959963984540054 * error
  return [error, value - margin, value + margin]
}

export function pathGradients(fit: ModelFit, g: number, { scale }: Data) {
  const { cov, h } = fit.fits[g]
  const { delta, parameters, paths } = fit.model.groups[g]
  const raw = Array<number>(fit.x.length).fill(0)
  const std = raw.slice()
  // d log SD(y) = d Var(y) / (2 Var(y)). Delta responses have fixed unit variance.
  const cache: Matrix = []
  function logSD(y: number) {
    if (cache[y]) return cache[y]
    const gradient = Array<number>(fit.x.length).fill(0)
    if (y >= delta)
      for (const { kind, id, i, j } of parameters) {
        if (id < 0 || !h[y][i] || (kind !== 'path' && kind !== 'residual')) continue
        const v = kind === 'path' ? cov[j][y] : i === j ? h[y][j] / 2 : h[y][j]
        gradient[id] += (h[y][i] * v) / cov[y][y]
      }
    cache[y] = gradient
    return gradient
  }

  function inference(from: number, to: number, beta: number, id = -1) {
    const x = logSD(from),
      y = logSD(to)
    const ratio = Math.sqrt(cov[from][from] / cov[to][to])
    for (let k = 0; k < std.length; k++) std[k] = beta * (x[k] - y[k])
    if (id >= 0) std[id] += ratio
    else {
      // Every summand has the same endpoints, so intermediate standard deviations cancel.
      const factor = ratio * (scale[from] / scale[to])
      for (let k = 0; k < std.length; k++) std[k] += raw[k] * factor
    }
    return standardized(beta, std, fit.vcov)
  }

  function effect(terms: Matrix, b: number[], beta: number) {
    raw.fill(0)
    for (const term of terms)
      for (const i of term) {
        let product = 1
        for (const j of term) if (i !== j) product *= b[j]
        const { id, i: to, j: from } = paths[i]
        raw[id] += product * (scale[to] / scale[from])
      }
    const first = paths[terms[0][0]],
      last = paths[terms[0][terms[0].length - 1]]
    return { error: standardError(raw, fit.vcov), interval: inference(first.j, last.i, beta) }
  }
  return { inference, effect, raw, std }
}

export function indirectDifferences(
  input: SemInput,
  effects: Matrix,
  gradients: EffectGradient[],
  vcov: Matrix,
) {
  const id = ([g, i]: Edge) => g * input.effects.length + i
  return (input.indirectContrasts ?? []).map(([a, b]) => {
    const i = id(a),
      j = id(b)
    const gradient = gradients[i].raw.map((v, k) => v - gradients[j].raw[k])
    const std = gradients[i].std.map((v, k) => v - gradients[j].std[k])
    const value = effects[i][2] - effects[j][2]
    const beta = effects[i][8] - effects[j][8]
    return [
      a[0] + 1,
      a[1] + 1,
      b[0] + 1,
      b[1] + 1,
      ...confidence(value, standardError(gradient, vcov)),
      beta,
      ...standardized(beta, std, vcov),
    ]
  })
}

export function pathComparisons(input: SemInput, fit: ModelFit | undefined, { scale }: Data) {
  const diff: Matrix = []
  const groups = fit?.model.groups ?? []
  const { x, vcov } = fit ?? { x: [], vcov: [] }
  const multiplier = ({ i, j }: Parameter) => scale[i] / scale[j]
  const value = (a: Parameter) => x[a.id] * multiplier(a)
  const covariance = (a: Parameter, b: Parameter) =>
    vcov[a.id][b.id] * multiplier(a) * multiplier(b)
  for (let g = 1; g < groups.length; g++)
    for (const [k, t] of groups[g].paths.entries()) {
      const ref = groups[0].paths[k]
      const se = Math.sqrt(
        Math.max(0, covariance(t, t) + covariance(ref, ref) - 2 * covariance(t, ref)),
      )
      diff.push([g + 1, k + 1, ...confidence(value(t) - value(ref), se)])
    }
  const term = ([g, k]: Edge) => groups[g].paths[k]
  const pathTests = (fit ? (input.equalPaths ?? []) : []).map(([reference, ...peers]) => {
    const ref = term(reference)
    const paths = peers.map(term)
    const values = paths.map((path) => value(path) - value(ref))
    const v = symmetric(
      paths.length,
      (i, j) =>
        covariance(paths[i], paths[j]) -
        covariance(paths[i], ref) -
        covariance(paths[j], ref) +
        covariance(ref, ref),
    )
    const w = positive(v)
    const chiSquare = w ? quad(values, w.inverse) : NaN
    return {
      /**
       * Joint Wald statistic for the block.
       *
       * 该区块的联合 Wald 统计量。
       */
      chiSquare,
      /**
       * Number of restrictions.
       *
       * 约束个数。
       */
      df: peers.length,
      /**
       * Upper-tail probability, unavailable for a singular covariance.
       *
       * 右尾概率，协方差矩阵奇异时不可用。
       */
      p: w ? c2p(chiSquare, peers.length) : NaN,
      /**
       * Group and path indices, reference group and path indices, difference from the first
       * coefficient, standard error, z, p and 95% confidence limits. Indices start at one.
       *
       * 组别与路径编号、参照组与路径编号、相对首个系数的差、标准误、z 值、p 值和 95% 置信区间上下限。
       * 编号从 1 开始。
       */
      differences: peers.map(([g, k], i) => [
        g + 1,
        k + 1,
        reference[0] + 1,
        reference[1] + 1,
        ...confidence(values[i], Math.sqrt(v[i][i])),
      ]),
    }
  })
  return {
    /**
     * Unconstrained coefficients minus their first-group counterparts, with group and path
     * indices, difference, standard error, z, p and 95% confidence limits.
     *
     * 自由模型下各组系数相对首组的差。每行依次为组别和路径编号、差值、标准误、z 值、p 值及 95% 置信区间上下限。
     */
    diff,
    /**
     * Wald tests from the free model, one per requested block when the free fit is proper.
     *
     * 自由模型得到恰当解时，列出每个指定约束区块的 Wald 检验。
     */
    pathTests,
  }
}
