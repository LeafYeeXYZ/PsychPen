import { tx } from '../../locale.ts'
import { dot, multiply, positive, quad, spd, transpose, zeros, type Matrix } from '../matrix.ts'
import { minimize } from '../optimize.ts'
import type { Mapping } from './constraints.ts'
import type { Data, LatentInput } from './data.ts'
import { measures, type TestStatistic } from './measures.ts'
import {
  admissible,
  derivatives,
  design,
  implied,
  residualIndex,
  type Design,
  type Direction,
  type Implied,
  type Model,
} from './model.ts'
import { normalDiscrepancy } from './normalDiscrepancy.ts'
import { normalSample, subset, type NormalSample, type Pattern } from './patterns.ts'
import { accumulateScores } from './scores.ts'

type MomentPair = Pick<Implied, 'mean' | 'cov'>

// Each pattern omits the Gaussian constant, which is restored for AIC and BIC.
function likelihood({ idx, mean, cov }: Pattern, fit: MomentPair) {
  const decomp = positive(idx.length === fit.cov.length ? fit.cov : subset(fit.cov, idx))
  if (!decomp) return
  const w = decomp.inverse
  const delta = idx.map((j, i) => fit.mean[j] - mean[i])
  const b = w.map((r) => dot(r, delta))
  const m = multiply(multiply(w, cov), w)
  let trace = 0
  for (let i = 0; i < w.length; i++) {
    trace += dot(w[i], cov[i])
    for (let j = 0; j < w.length; j++) m[i][j] += b[i] * b[j]
  }
  const loss = (decomp.logdet + trace + dot(delta, b)) * 0.5
  return { w, m, b, loss }
}

function evaluated(pattern: Pattern, fit: MomentPair) {
  const result = likelihood(pattern, fit)
  if (!result)
    throw new Error(
      tx(
        '模型隐含协方差非正定，请检查共线性或模型设定',
        'The implied covariance matrix is not positive definite. Check collinearity and model specification',
      ),
    )
  return result
}

function normalObjective(model: Model, samples: NormalSample[], n: number) {
  return (x: number[]) => {
    let value = 0
    const gradient = Array<number>(x.length).fill(0)
    for (const [g, group] of model.groups.entries()) {
      const fit = implied(group, x)
      const { h, cov, mean } = fit
      for (const pattern of samples[g].patterns) {
        const lp = likelihood(pattern, fit)
        if (!lp || !Number.isFinite(lp.loss)) return
        const { w, m, b } = lp,
          idx = pattern.idx,
          f = pattern.n / n
        value += f * lp.loss
        // Read H by column to avoid transposing it and allocating derivatives at every trial.
        for (const { kind, i, j, id } of group.parameters) {
          if (id < 0) continue
          let s = 0
          for (let a = 0; a < idx.length; a++) {
            const u = h[idx[a]][i]
            if (!u) continue
            if (kind === 'mean') {
              s += u * b[a]
              continue
            }
            let t = 0
            const row = w[a],
              product = m[a]
            if (kind === 'path') {
              t = mean[j] * b[a]
              const v = cov[j]
              for (let k = 0; k < idx.length; k++) t += (row[k] - product[k]) * v[idx[k]]
            } else {
              for (let k = 0; k < idx.length; k++) t += (row[k] - product[k]) * h[idx[k]][j]
              if (i === j) t *= 0.5
            }
            s += u * t
          }
          gradient[id] += s * f
        }
      }
    }
    return { value, gradient }
  }
}

function weighted(
  dir: Direction,
  idx: number[],
  w: Matrix,
  m: Matrix,
  b: number[],
  observed: boolean,
) {
  const u = idx.map((i) => dir.u[i]),
    v = idx.map((i) => dir.v[i])
  return {
    dir,
    u,
    v,
    wu: w.map((r) => dot(r, u)),
    wv: w.map((r) => dot(r, v)),
    mu: observed ? m.map((r) => dot(r, u)) : [],
    mv: observed ? m.map((r) => dot(r, v)) : [],
    bu: observed ? dot(u, b) : 0,
    bv: observed ? dot(v, b) : 0,
  }
}
type Weighted = ReturnType<typeof weighted>

// Observed information includes second derivatives of the path model.
// Scores for shared parameters need not vanish in each group.
function information(a: Weighted, b: Weighted, fit: Implied, observed: boolean) {
  const ca = a.dir.c,
    cb = b.dir.c
  let uu = 0,
    uv = 0,
    vu = 0,
    vv = 0
  for (let i = 0; i < a.u.length; i++) {
    uu += a.u[i] * b.wu[i]
    uv += a.u[i] * b.wv[i]
    vu += a.v[i] * b.wu[i]
    vv += a.v[i] * b.wv[i]
  }
  if (!observed) return ca * cb * uu + uu * vv + uv * vu
  let umu = 0,
    umv = 0,
    vmu = 0,
    vmv = 0
  for (let i = 0; i < a.u.length; i++) {
    umu += a.u[i] * b.mu[i]
    umv += a.u[i] * b.mv[i]
    vmu += a.v[i] * b.mu[i]
    vmv += a.v[i] * b.mv[i]
  }
  let value =
    ca * cb * uu +
    uu * (vmv - vv) +
    uv * (vmu - vu) +
    umu * vv +
    umv * vu -
    ca * (uu * b.bv + uv * b.bu) -
    cb * (uu * a.bv + vu * a.bu)
  const s = a.dir.term,
    t = b.dir.term
  if (t.kind === 'path') {
    value += fit.h[t.j][s.i] * (ca * b.bu + vu - vmu)
    if (s.kind === 'residual') value += (s.i === s.j ? 0.5 : 1) * fit.h[t.j][s.j] * (uu - umu)
  }
  if (s.kind === 'path') {
    value += b.dir.u[s.j] * (cb * a.bu + uv - umv) + b.dir.v[s.j] * (uu - umu)
  }
  return value
}

function accumulate(
  sample: NormalSample,
  group: Design,
  fit: Implied,
  bread: Matrix,
  observed: boolean,
  meat?: Matrix,
) {
  const directions = derivatives(group, fit)
  for (const pattern of sample.patterns) {
    const { w, m, b } = evaluated(pattern, fit)
    const { idx } = pattern
    const dirs = directions.map((d) => weighted(d, idx, w, m, b, observed))
    const ids = dirs.map((d) => d.dir.term.id)
    for (let j = 0; j < dirs.length; j++)
      for (let i = 0; i <= j; i++) {
        const v = pattern.n * information(dirs[i], dirs[j], fit, observed)
        bread[ids[i]][ids[j]] += v
        if (i !== j) bread[ids[j]][ids[i]] += v
      }
    if (meat && dirs.length) {
      const terms = dirs.map(({ dir, u, wu, wv }) => ({
        id: dir.term.id,
        c: dir.c,
        wu,
        wv,
        center: dot(u, wv),
      }))
      if (new Set(ids).size === ids.length) {
        accumulateScores(sample.columns, fit.mean, pattern, terms, meat)
      } else {
        // The kernel packs one triangle by term. Project it onto shared IDs only
        // after accumulation, counting both cross-products on a shared diagonal.
        const local = zeros(terms.length)
        terms.forEach((term, i) => (term.id = i))
        accumulateScores(sample.columns, fit.mean, pattern, terms, local)
        for (let i = 0; i < ids.length; i++)
          for (let j = 0; j <= i; j++)
            meat[ids[i]][ids[j]] += local[i][j] * (i !== j && ids[i] === ids[j] ? 2 : 1)
      }
    }
  }
}

function sandwich(bread: Matrix, meat: Matrix, jacobian?: Matrix) {
  const reduced = spd(
    bread,
    tx(
      '观测信息矩阵非正定，模型可能未识别或存在共线性',
      'The observed information matrix is not positive definite. Check identification and collinearity',
    ),
  ).inverse
  const inv = jacobian ? multiply(multiply(jacobian, reduced), transpose(jacobian)) : reduced
  let trace = 0
  for (let i = 0; i < meat.length; i++)
    for (let j = 0; j <= i; j++) {
      // Equality constraints can put local parameter IDs in a different order from the global IDs.
      if (i !== j) meat[i][j] = meat[j][i] = meat[i][j] + meat[j][i]
      trace += (i === j ? 1 : 2) * meat[i][j] * inv[i][j]
    }
  return { trace, reduced }
}

// The saturated model has no paths. Its directions are coordinate vectors,
// and terms involving missing variables contribute exactly zero to this pattern.
function saturatedTerms(idx: number[], w: Matrix) {
  const zero = Array<number>(idx.length).fill(0)
  const terms = []
  for (const [i, col] of idx.entries()) {
    const id = (col * (col + 3)) / 2
    terms.push({ id, i, j: 0, f: 0, c: 1, wu: w[i], wv: zero, center: 0 })
    for (let j = 0; j <= i; j++) {
      const f = i === j ? 0.5 : 1
      terms.push({
        id: id + 1 + idx[j],
        i,
        j,
        f,
        c: 0,
        wu: w[i],
        wv: i === j ? w[j].map((v) => v * f) : w[j],
        center: w[i][j] * f,
      })
    }
  }
  return terms
}

type SaturatedTerm = ReturnType<typeof saturatedTerms>[number]

function saturatedInformation(
  a: SaturatedTerm,
  d: SaturatedTerm,
  w: Matrix,
  m: Matrix,
  b: number[],
) {
  const uu = w[a.i][d.i]
  if (a.c && d.c) return uu
  const uv = w[a.i][d.j] * d.f,
    vu = w[a.j][d.i] * a.f
  if (a.c) return -(uu * (b[d.j] * d.f) + uv * b[d.i])
  if (d.c) return -(uu * (b[a.j] * a.f) + vu * b[a.i])
  const vv = w[a.j][d.j] * d.f * a.f,
    umu = m[a.i][d.i],
    umv = m[a.i][d.j] * d.f,
    vmu = m[a.j][d.i] * a.f,
    vmv = m[a.j][d.j] * d.f * a.f
  return uu * (vmv - vv) + uv * (vmu - vu) + umu * vv + umv * vu
}

function saturatedTrace(sample: NormalSample) {
  const { mean, n, columns } = sample,
    p = mean.length
  if (!sample.missing) {
    const w = sample.decomposition.inverse,
      dev = new Float64Array(p)
    let total = 0
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < p; i++) dev[i] = columns[i][r] - mean[i]
      total += quad(dev, w) ** 2
    }
    return (total / n + p) / 2
  }
  const k = (p * (p + 3)) / 2,
    bread = zeros(k),
    meat = zeros(k)
  for (const pattern of sample.patterns) {
    const { w, m, b } = evaluated(pattern, sample)
    const terms = saturatedTerms(pattern.idx, w)
    for (let j = 0; j < terms.length; j++)
      for (let i = 0; i <= j; i++) {
        const left = terms[i],
          right = terms[j]
        const value = pattern.n * saturatedInformation(left, right, w, m, b)
        bread[left.id][right.id] += value
        if (i !== j) bread[right.id][left.id] += value
      }
    accumulateScores(columns, mean, pattern, terms, meat)
  }
  return sandwich(bread, meat).trace
}

function independentTrace({ columns, stats }: NormalSample) {
  let trace = 0
  for (const [i, col] of columns.entries()) {
    const { mean, variance, n } = stats[i]
    let sum = 0
    for (let r = 0; r < col.length; r++) {
      const x = col[r]
      if (Number.isFinite(x)) {
        const d2 = (x - mean) ** 2 / variance
        sum += d2 ** 2
      }
    }
    trace += (sum / n + 1) / 2
  }
  return trace
}

function statistic(raw: number, df: number, trace: number) {
  const scale = df > 0 ? trace / df : 1
  return { raw, df, scale, chi: scale > 0 ? raw / scale : NaN }
}

export function normalContext(data: Data, robust: boolean, summary?: NormalSample) {
  const p = data.p
  if (
    robust &&
    (p * (p + 3)) / 2 > 1800 &&
    data.data.some((cols) => cols.some((col) => !col.every(Number.isFinite)))
  )
    throw new Error(
      tx(
        '缺失模式的饱和模型过大，请减少观测变量或采用整行删除',
        'The saturated model is too large. Use fewer observed variables or listwise deletion',
      ),
    )
  const samples = summary
    ? [summary]
    : data.data.map((cols) => normalSample(cols, data.data.length))
  let saturated = 0,
    independent = 0,
    trace = 0,
    baseTrace = 0,
    constant = 0
  for (const s of samples) {
    // For complete data, the saturated trace is p. The independence model uses each column's count.
    if (s.missing) {
      for (const pattern of s.patterns) saturated += pattern.n * evaluated(pattern, s).loss
    } else saturated += s.n * (s.decomposition.logdet + p) * 0.5
    for (const [j, { n, variance }] of s.stats.entries()) {
      independent += n * (1 + Math.log(variance)) * 0.5
      constant += n * (Math.log(data.scale[j]) + Math.log(2 * Math.PI) * 0.5)
    }
    if (robust) {
      trace += saturatedTrace(s)
      baseTrace += independentTrace(s)
    }
  }
  const df = (p * (p - 1) * samples.length) / 2
  const baseline = statistic(
    Math.max(0, 2 * (independent - saturated)),
    df,
    robust ? trace - baseTrace : df,
  )
  return { data, samples, robust, constant, saturated, baseline, trace }
}

export function checkDf(df: number) {
  if (df < 0)
    throw new Error(
      tx(
        '模型自由度为负，无法识别，请核查指标数与残差相关',
        'Negative degrees of freedom. Check the number of indicators and residual correlations',
      ),
    )
}
function project(matrix: Matrix, jacobian: Matrix) {
  return multiply(transpose(jacobian), multiply(matrix, jacobian))
}

function minimizeNormal(
  initial: number[],
  evaluate: ReturnType<typeof normalObjective>,
  metric: Matrix | undefined,
  rescale: boolean,
) {
  const options = { metric, tolerance: 1e-14, iterations: 500 }
  // Skip the coordinate maps when the per-observation scales are already within
  // one order of magnitude of unity.
  if (!rescale || !metric?.some((row, i) => row[i] < 0.01 || row[i] > 100))
    return minimize(initial, evaluate, options)
  // Use inverse information to put the stopping tests in comparable units.
  // Binary powers preserve the original values when evaluating shared or constrained terms.
  const scale = metric.map((row, i) => 2 ** Math.round(Math.log2(row[i]) / 2))
  const restore = (values: number[]) => values.map((v, i) => v * scale[i])
  const relative = (values: number[]) => values.map((v, i) => v / scale[i])
  const opt = minimize(
    relative(initial),
    (point) => {
      const trial = evaluate(restore(point))
      if (trial) return { value: trial.value, gradient: restore(trial.gradient) }
    },
    { ...options, metric: metric.map((row, i) => row.map((v, j) => v / scale[i] / scale[j])) },
  )
  return { ...opt, x: restore(opt.x), gradient: relative(opt.gradient) }
}

export function estimateNormal(
  model: Model,
  samples: NormalSample[],
  n: number,
  {
    mapping,
    refine = false,
    rescale = false,
    initial = mapping?.initial ?? model.initial,
    metric,
  }: {
    mapping?: Mapping
    refine?: boolean
    rescale?: boolean
    initial?: number[]
    metric?: Matrix
  } = {},
) {
  const objective = normalObjective(model, samples, n)
  const start = mapping?.expand(initial)
  const evaluate = mapping
    ? (values: number[]) => {
        let point
        try {
          point = mapping.expand(values)
        } catch (error) {
          // An intermediate line-search trial may hit a pole in a valid expression.
          if (error instanceof RangeError) return
          throw error
        }
        const result = objective(point.x)
        if (!result) return
        return {
          value: result.value,
          gradient: mapping.project(result.gradient, point.jacobian),
        }
      }
    : objective
  if (!metric) {
    const h = zeros(model.k)
    for (const [g, group] of model.groups.entries())
      accumulate(samples[g], group, implied(group, start?.x ?? initial), h, false)
    metric = positive(start ? project(h, start.jacobian) : h)?.inverse.map((row) =>
      row.map((v) => v * n),
    )
  }
  let opt = minimizeNormal(initial, evaluate, metric, rescale)
  if (!opt.converged || !opt.gradient.every(Number.isFinite))
    throw new Error(
      tx(
        '模型未收敛，请检查模型识别、变量相关和样本量',
        'Model failed to converge. Check identification, correlations and sample size',
      ),
    )
  // The likelihood may round to a constant before the score vanishes. Accept a
  // Newton step only if the score improves without a detectable increase in loss.
  if (refine && !mapping && opt.gradient.some((v) => Math.abs(v) > 1e-14)) {
    const h = zeros(model.k)
    for (const [g, group] of model.groups.entries())
      accumulate(samples[g], group, implied(group, opt.x), h, true)
    const inverse = positive(h)?.inverse
    if (inverse) {
      const x = opt.x.map((v, i) => v - n * dot(inverse[i], opt.gradient))
      const trial = evaluate(x)
      if (
        trial &&
        trial.value <= opt.value + 32 * Number.EPSILON * (1 + Math.abs(opt.value)) &&
        dot(trial.gradient, trial.gradient) < dot(opt.gradient, opt.gradient)
      )
        opt = { ...opt, ...trial, x }
    }
  }
  const point = mapping?.expand(opt.x)
  const x = point?.x ?? opt.x
  const fits = model.groups.map((group) => implied(group, x))
  const proper = fits.every((f, g) => admissible(model.groups[g], f))
  return {
    x,
    fits,
    proper,
    loss: opt.value * n,
    gradient: opt.gradient,
    jacobian: point?.jacobian,
    independent: opt.x,
  }
}

export function fitNormal(
  input: LatentInput | Model,
  ctx: ReturnType<typeof normalContext>,
  step = 0,
  mapping?: Mapping,
  refine = false,
) {
  const { samples, robust, data } = ctx,
    { p, n } = data
  const model = 'initial' in input ? input : design(input, samples, step),
    { groups, k, meanStructure } = model
  const count = mapping?.initial.length ?? k
  const df = (groups.length * p * (p + (meanStructure ? 3 : 1))) / 2 - count
  checkDf(df)
  const { jacobian, independent, ...fit } = estimateNormal(model, samples, n, {
    mapping,
    refine,
    rescale: 'initial' in input,
  })
  const observed = robust || ('fiml' in input && input.fiml)
  const h = zeros(k),
    j = robust ? zeros(k) : undefined
  for (const [g, group] of groups.entries())
    accumulate(samples[g], group, fit.fits[g], h, observed, j)
  const bread = jacobian ? project(h, jacobian) : h
  if (observed && mapping && jacobian) {
    // The ambient score need not vanish. Its contraction with the constraint
    // Hessians contributes to the observed bread, but not expected information.
    const score = normalObjective(model, samples, n)(fit.x)?.gradient
    if (!score)
      throw new RangeError(
        tx('无法计算约束模型的梯度', 'Unable to evaluate the constrained model gradient.'),
      )
    const correction = mapping.curvature(independent, score)
    for (let a = 0; a < count; a++)
      for (let b = 0; b < count; b++) bread[a][b] += n * correction[a][b]
  }
  const { reduced, trace } = j
    ? sandwich(bread, j, jacobian)
    : {
        reduced: spd(
          bread,
          tx(
            '参数协方差异常，模型可能未识别，请核查指标与残差相关',
            'Invalid parameter covariance. Check identification, indicators and residual correlations',
          ),
        ).inverse,
        trace: 0,
      }
  const scores = j && jacobian ? project(j, jacobian) : j
  const sampling = scores && k ? multiply(multiply(reduced, scores), reduced) : reduced
  const coordinates = jacobian ? { jacobian, vcov: sampling } : undefined
  const vcov = jacobian ? multiply(multiply(jacobian, sampling), transpose(jacobian)) : sampling
  let raw = df === 0 ? 0 : Math.max(0, 2 * (fit.loss - ctx.saturated))
  // Use the whitened residuals when rounding the two losses can consume the
  // relative error budget. The one-df tail is especially sensitive near zero.
  const roundoff = 4 * Number.EPSILON * Math.max(n * p, Math.abs(fit.loss), Math.abs(ctx.saturated))
  if (df && raw * 1e-12 <= roundoff) raw = normalDiscrepancy(samples, fit.fits, raw)
  // With complete data, means contribute p to the saturated trace. This term
  // already cancels in the comparison with the independence model.
  const fullTrace = meanStructure ? ctx.trace : ctx.trace - p
  const test = statistic(raw, df, robust ? fullTrace - trace : df)
  const srmr = residualIndex(samples, fit.fits, meanStructure)
  const stats = measures(
    test,
    ctx.baseline,
    n,
    groups.length,
    srmr,
    -fit.loss - ctx.constant,
    count,
  )
  return { ...fit, model, vcov, test, stats, coordinates }
}

export type ModelFit = {
  model: Model
  coordinates?: { jacobian: Matrix; vcov: Matrix }
  x: number[]
  fits: Implied[]
  proper: boolean
  vcov: Matrix
  test: TestStatistic
  stats: number[]
}
