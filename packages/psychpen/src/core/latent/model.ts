import { tx } from '../../locale.ts'
import {
  dot,
  identity,
  multiply,
  positive,
  symmetric,
  transpose,
  zeros,
  type Matrix,
} from '../matrix.ts'
import { checkParameters, type Edge, type LatentInput, type Moments } from './data.ts'
import { sharedCuts, type CfaRelease } from './partial.ts'
import { subset } from './patterns.ts'

export interface Parameter {
  kind: 'path' | 'residual' | 'mean' | 'cut'
  i: number
  j: number
  id: number
  value: number
  label?: string
}
export type Design = {
  p: number
  dimension: number
  orderedPaths: Parameter[]
  parameters: Parameter[]
  paths: Parameter[]
  loadings: Parameter[]
  covariances: Parameter[]
  means: Parameter[]
  cuts: Matrix
  delta: number
}

export const sequence = (length: number, offset = 0) => Array.from({ length }, (_, i) => i + offset)
export function blocks(sizes: number[]) {
  let start = 0
  return sizes.map((size) => {
    const ids = sequence(size, start)
    start += size
    return ids
  })
}

export function topology(parents: number[][]) {
  const seen = new Set<number>(),
    order: number[] = []
  while (order.length < parents.length) {
    const prev = order.length
    for (let i = 0; i < parents.length; i++)
      if (!seen.has(i) && parents[i].every((j) => seen.has(j))) {
        order.push(i)
        seen.add(i)
      }
    if (prev === order.length)
      throw new Error(
        tx(
          '路径中存在循环或自我预测，请指定无环结构',
          'Remove cycles and self-prediction from the path model',
        ),
      )
  }
  return order
}

// Within-factor correlations seed the loadings. Adjust the covariance proxy for
// measurement error before initializing the regressions.
export function starting(
  sample: Moments,
  items: number[][],
  parents: number[][],
  groupedOrdinal: boolean,
) {
  const { cov, mean } = sample,
    p = cov.length,
    d = parents.length
  const sd = sequence(p).map((i) => Math.sqrt(cov[i][i]))
  const assoc = (i: number, j: number) => cov[i][j] / (sd[i] * sd[j])
  const load: number[] = [],
    psi: number[] = [],
    score = identity(d)
  for (const [f, block] of items.entries()) {
    const root = block[0],
      a = p + f
    if (!block.length) {
      sd[a] = 1
      continue
    }
    const sign = block.map((i) => (i === root || assoc(i, root) >= 0 ? 1 : -1))
    const sums = block.map((i, k) =>
      block.reduce((v, j, l) => (i === j ? v : v + assoc(i, j) * sign[k] * sign[l]), 0),
    )
    const average = sums.reduce((s, v) => s + v, 0) / block.length
    let weight = 0
    for (const [k, i] of block.entries()) {
      const base =
        average > 0.03 ? (Math.sqrt(average / (block.length - 1)) * sums[k]) / average : 0.5
      const lambda = sign[k] * Math.min(0.95, Math.max(0.25, base))
      const loading = groupedOrdinal ? lambda / Math.sqrt(1 - lambda ** 2) : lambda * sd[i]
      if (i === root) sd[a] = groupedOrdinal ? 1 : loading
      load[i] = loading / sd[a]
      psi[i] = groupedOrdinal ? 1 : sd[i] ** 2 * (1 - lambda ** 2)
      score[a][i] = sign[k] / sd[i]
      weight += Math.abs(lambda)
    }
    for (const i of block) score[a][i] *= sd[a] / weight
  }
  const proxy = symmetric(d, (i, j) => {
    if (i === j) return sd[i] ** 2
    if (i < p && j < p) return cov[i][j]
    let v = 0
    for (let k = 0; k < p; k++)
      if (score[i][k]) for (let l = 0; l < p; l++) v += score[i][k] * cov[k][l] * score[j][l]
    const cap = sd[i] * sd[j] * 0.94
    return Math.max(-cap, Math.min(cap, v))
  })
  const beta = zeros(d),
    mu = sequence(d).map((i) => mean[i] ?? 0)
  for (const [i, pred] of parents.entries()) {
    if (load[i] !== undefined) continue
    psi[i] = sd[i] ** 2
    if (!pred.length) continue
    const w = positive(subset(proxy, pred))?.inverse
    if (!w) continue
    const cross = pred.map((j) => proxy[i][j])
    const b = w.map((row) => dot(row, cross))
    if (b.some((v, k) => Math.abs(v) * sd[pred[k]] > 3 * sd[i])) continue
    for (const [k, j] of pred.entries()) beta[i][j] = b[k]
    psi[i] = Math.max(0.1 * psi[i], psi[i] - dot(b, cross))
    if (i < p)
      mu[i] -= dot(
        b,
        pred.map((j) => mean[j] ?? 0),
      )
  }
  return { load, psi, beta, proxy, mu }
}

export function numbering() {
  const shared = new Map<string, number>(),
    initial: number[] = [],
    counts: number[] = []
  function free(value: number, key?: string) {
    const id = (key === undefined ? undefined : shared.get(key)) ?? initial.length
    if (id === initial.length) {
      initial.push(value)
      counts.push(1)
      if (key !== undefined) shared.set(key, id)
    } else initial[id] += (value - initial[id]) / ++counts[id]
    return id
  }
  return { initial, counts, free }
}

/**
 * Build the model for the requested invariance step. Equal parameters share an ID across groups.
 *
 * 按指定的等价性检验层级构建模型。受相等约束的参数在各组共用同一编号。
 */
export function design(
  input: LatentInput,
  samples: (Moments & { balanced?: number[] })[],
  step: number,
) {
  const p = samples[0].mean.length,
    d = p + input.sizes.length,
    items = blocks(input.sizes)
  const itemCount = items.flat().length
  const cfa = input.kind === 'cfa',
    ordered = input.estimator === 'WLSMV'
  const meanStructure =
    !cfa || ordered || input.fiml || samples.length > 1 || input.meanStructure === true
  // Single-group ordinal CFA uses Delta with marker items. Multigroup ordinal
  // CFA starts with Theta and unit factor variances before imposing equality constraints.
  const groupedOrdinal = cfa && ordered && samples.length > 1
  const thetaSem = !cfa && ordered && (samples.length > 1 || !!input.nOrderedOutcomes)
  const metric = !cfa || step >= (ordered ? 2 : 1),
    scalar = cfa && step >= (ordered ? 3 : 2),
    strict = cfa && step >= (ordered ? 4 : 3)
  const edges = cfa ? [] : input.paths
  const pairs: Edge[] = cfa
    ? items.flatMap((_, i) => items.slice(i + 1).map((_other, j): Edge => [p + i, p + i + 1 + j]))
    : input.covariances
  const parents = Array.from({ length: d }, (): number[] => [])
  for (const [i, j] of edges) parents[i].push(j)
  for (const [f, block] of items.entries()) for (const i of block) parents[i].push(p + f)
  const order = topology(parents)
  const rank = Array<number>(order.length).fill(0)
  order.forEach((node, i) => (rank[node] = i))
  const { initial, free } = numbering()
  const groups = samples.map((sample, g): Design => {
    const parameters: Parameter[] = []
    function param(
      kind: Parameter['kind'],
      i: number,
      j: number,
      value: number,
      equal: boolean | string = false,
      fixed = false,
    ) {
      const id = fixed
        ? -1
        : free(
            value,
            typeof equal === 'string' ? equal : equal ? [kind, i, j].join('/') : undefined,
          )
      const a = { kind, i, j, value, id }
      parameters.push(a)
      return a
    }
    const { psi, load, beta, proxy, mu } = starting(sample, items, parents, groupedOrdinal)
    const equality: string[] = []
    if (!cfa && input.equalPaths)
      input.equalPaths.forEach((block, index) => {
        for (const [group, k] of block) if (group === g) equality[k] = 'block/' + index
      })
    const paths = edges.map(([i, j], k) => param('path', i, j, beta[i][j], equality[k] ?? step > 0))
    const releases = cfa && g && step ? input.release?.filter((t) => t.group === g) : undefined
    const equal = (i: number, parameter: CfaRelease['parameter'], threshold?: number) =>
      !releases?.some(
        (t) =>
          t.item === i &&
          t.parameter === parameter &&
          (t.threshold === undefined || t.threshold === threshold),
      )
    const loadings = items.flatMap((block, f) =>
      block.map((i, k) =>
        param('path', i, p + f, load[i], metric && equal(i, 'loading'), k === 0 && !groupedOrdinal),
      ),
    )
    for (let i = 0; i < d; i++) {
      if (thetaSem && i < sample.cuts.length) {
        // Equal loadings and thresholds link the factors across groups. Ordered
        // outcomes have their own thresholds and unit residuals in every group.
        const indicator = i < itemCount
        param('residual', i, i, 1, false, !g || !indicator)
        const sd = indicator ? Math.sqrt(1 + load[i] ** 2 * psi[parents[i][0]]) : 1
        for (const [k, t] of sample.cuts[i].entries()) param('cut', i, k, t * sd, indicator)
        continue
      }
      if (i < itemCount && ordered) {
        if (groupedOrdinal) {
          const common = sharedCuts(
            sample.cuts[i].length,
            releases?.filter((t) => t.item === i),
          )
          // The first shared cut anchors location. Before loading equality a second
          // cut is needed to estimate the response scale outside the reference group.
          const fixed = !g || !step || (!metric && common < 2) || (strict && equal(i, 'residual'))
          param('residual', i, i, 1, false, fixed)
          if (g && step && common && (!scalar || !equal(i, 'intercept'))) param('mean', i, 0, 0)
        }
        for (const [k, t] of sample.cuts[i].entries()) {
          const sd = groupedOrdinal ? Math.sqrt(1 + load[i] ** 2 * psi[parents[i][0]]) : 1
          param('cut', i, k, t * sd, step > 0 && equal(i, 'threshold', k))
        }
      } else if (ordered && sample.balanced?.includes(i)) {
        if (parents[i].length)
          throw new RangeError(
            tx(
              '连续因变量为等频二分类变量，无法估计方差权重。请将其指定为有序因变量',
              'An outcome treated as continuous has two equally frequent values and no variance weight. Specify it as an ordered outcome.',
            ),
          )
        param('residual', i, i, sample.cov[i][i], false, true)
        param('mean', i, 0, mu[i])
      } else {
        const fixed = groupedOrdinal && i >= p && (!metric || !g)
        param(
          'residual',
          i,
          i,
          fixed ? 1 : psi[i],
          i < itemCount && strict && equal(i, 'residual'),
          fixed,
        )
        // Covariance-only fits center items at their sample means without estimating intercepts.
        if (i < p) param('mean', i, 0, mu[i], scalar && equal(i, 'intercept'), !meanStructure)
      }
    }
    const means = (scalar || thetaSem) && g ? items.map((_, f) => param('mean', p + f, 0, 0)) : []
    const covariances = pairs.map(([i, j]) =>
      param('residual', i, j, parents[i].length || parents[j].length ? 0 : proxy[i][j]),
    )
    return {
      p,
      dimension: order.length,
      orderedPaths: [...paths, ...loadings].toSorted((a, b) => rank[a.i] - rank[b.i] || a.j - b.j),
      parameters,
      paths,
      loadings,
      covariances,
      means,
      cuts: sample.cuts,
      delta: ordered && !groupedOrdinal && !thetaSem ? itemCount : 0,
    }
  })
  const k = initial.length
  checkParameters(k)
  // Fall back to independent disturbances if the implied covariance fails the definiteness check.
  if (
    groups.some(
      (m) =>
        !positive(
          implied(m, initial)
            .cov.slice(0, p)
            .map((r) => r.slice(0, p)),
        ),
    )
  ) {
    for (const group of groups) for (const v of group.covariances) initial[v.id] = 0
  }
  return { groups, initial, k, meanStructure }
}
export type Model = ReturnType<typeof design>
export const estimate = (term: Parameter, x: number[]) => (term.id < 0 ? term.value : x[term.id])

/**
 * Compute means and covariances for all nodes. Paths must be in topological order.
 *
 * 计算所有节点的模型隐含均值和协方差。路径须按拓扑顺序排列。
 */
export function implied(group: Design, x: number[]) {
  const d = group.dimension
  const h = identity(d),
    residual = zeros(d),
    mean = Array<number>(d).fill(0)
  const cuts = group.cuts.map((row) => row.slice())
  for (const t of group.parameters) {
    const { i, j } = t,
      val = estimate(t, x)
    switch (t.kind) {
      case 'residual':
        residual[i][j] = residual[j][i] = val
        break
      case 'mean':
        mean[i] = val
        break
      case 'cut':
        cuts[i][j] = val
        break
    }
  }
  for (const path of group.orderedPaths) {
    const { i, j } = path,
      b = estimate(path, x)
    mean[i] += b * mean[j]
    for (let k = 0; k < d; k++) h[i][k] += b * h[j][k]
  }
  const tmp = multiply(h, residual),
    cov = symmetric(d, (i, j) => dot(tmp[i], h[j]))
  for (let i = 0; i < group.delta; i++) {
    residual[i][i] = 1 - cov[i][i]
    cov[i][i] = 1
  }
  return { mean, cov, h, residual, cuts }
}
export type Implied = ReturnType<typeof implied>

export function admissible(group: Design, fit: Implied) {
  const { residual, cov } = fit
  // Releasing individual cuts can reverse adjacent thresholds.
  for (const cuts of fit.cuts)
    for (let k = 1; k < cuts.length; k++) if (!(cuts[k - 1] < cuts[k])) return false
  // Indicator and latent disturbances may covary, so check the full matrix.
  if (cov.some((r, i) => !(r[i] > 0)) || !positive(residual)) return false
  const latent = sequence(cov.length - group.p, group.p)
  return !latent.length || !!positive(subset(cov, latent))
}

/**
 * Represent each free term’s moment derivatives as dΣ = uv′ + vu′ and dμ = cu.
 *
 * 每个自由参数项的矩导数表示为 dΣ = uv′ + vu′ 和 dμ = cu。
 */
export function derivatives(group: Design, fit: Implied) {
  const { mean, cov, h } = fit,
    columns = transpose(h)
  const zero = Array<number>(mean.length).fill(0)
  return group.parameters
    .filter((t) => t.id >= 0)
    .map((term) => {
      const { kind, i, j } = term,
        u = columns[i]
      const v =
        kind === 'path'
          ? cov[j]
          : kind === 'residual'
            ? i === j
              ? u.map((x) => x * 0.5)
              : columns[j]
            : zero
      const c = kind === 'path' ? mean[j] : kind === 'mean' ? 1 : 0
      return { term, u, v, c }
    })
}
export type Direction = ReturnType<typeof derivatives>[number]

// Scaling continuous residuals by sample standard deviations keeps SRMR invariant to shifts.
export function residualIndex(samples: Moments[], fits: Implied[], meanStructure = true) {
  let n = 0,
    rms = 0
  for (const [g, s] of samples.entries()) {
    const { mean, cov } = fits[g],
      p = s.mean.length,
      ordered = !!s.cuts.length
    let ss = 0
    for (let i = 0; i < p; i++) {
      const v = s.cov[i][i]
      if (!ordered && meanStructure) ss += (s.mean[i] - mean[i]) ** 2 / v
      for (let j = 0; j < (ordered ? i : i + 1); j++) {
        const sd = Math.sqrt(v * s.cov[j][j])
        if (!ordered) {
          ss += ((s.cov[i][j] - cov[i][j]) / sd) ** 2
          continue
        }
        const denominator = Math.sqrt(
          (s.cuts[i]?.length ? cov[i][i] : v) * (s.cuts[j]?.length ? cov[j][j] : s.cov[j][j]),
        )
        ss += (s.cov[i][j] / sd - cov[i][j] / denominator) ** 2
      }
    }
    rms += s.n * Math.sqrt((2 * ss) / (p * (p + (ordered || !meanStructure ? 1 : 3))))
    n += s.n
  }
  return rms / n
}
