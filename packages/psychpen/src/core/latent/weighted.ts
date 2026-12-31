import { tx } from '../../locale.ts'
import { c2p } from '../distribution/c.ts'
import {
  dot,
  multiply,
  positive,
  spd,
  symmetric,
  transpose,
  zeros,
  type Matrix,
} from '../matrix.ts'
import { minimize } from '../optimize.ts'
import type { Data, LatentInput } from './data.ts'
import { measures } from './measures.ts'
import {
  admissible,
  derivatives,
  design,
  implied,
  residualIndex,
  type Design,
  type Implied,
  type Model,
} from './model.ts'
import { checkDf } from './normal.ts'
import { ordinalSamplePlan, type OrdinalSample } from './ordinalSample.ts'

function predicted(s: OrdinalSample, group: Design, fit: Implied, k: number) {
  const { cov, mean, cuts } = fit
  const sd = mean.slice(0, group.p).map((_, i) => (i < cuts.length ? Math.sqrt(cov[i][i]) : 1))
  if (!sd.every((v) => v > 0 && Number.isFinite(v))) return
  const stats = [
    ...cuts.flatMap((row, i) => row.map((t) => (t - mean[i]) / sd[i])),
    ...s.continuous.map((i) => mean[i]),
    ...s.continuous.map((i) => cov[i][i]),
    ...s.pairs.map(([i, j]) => cov[i][j] / (sd[i] * sd[j])),
  ]
  const delta = zeros(stats.length, k)
  let pos = 0
  const start = cuts.map((row) => {
    const offset = pos
    pos += row.length
    return offset
  })
  for (const { term, u, v, c } of derivatives(group, fit)) {
    const { id } = term
    if (term.kind === 'cut') {
      delta[start[term.i] + term.j][id] += 1 / sd[term.i]
      continue
    }
    const scale = sd.map((_, i) =>
      i < cuts.length && i >= group.delta ? (u[i] * v[i]) / cov[i][i] : 0,
    )
    let m = 0
    for (let i = 0; i < cuts.length; i++)
      for (let j = 0; j < cuts[i].length; j++) {
        delta[m][id] += (-c * u[i]) / sd[i] - stats[m] * scale[i]
        m++
      }
    for (const i of s.continuous) delta[m++][id] += c * u[i]
    for (const i of s.continuous) delta[m++][id] += 2 * u[i] * v[i]
    for (const [i, j] of s.pairs) {
      delta[m][id] +=
        (u[i] * v[j] + v[i] * u[j]) / (sd[i] * sd[j]) - stats[m] * (scale[i] + scale[j])
      m++
    }
  }
  return { stats, delta, sd }
}

function objective(samples: OrdinalSample[], model: Model, n: number) {
  return (x: number[]) => {
    let value = 0
    const gradient = Array<number>(x.length).fill(0)
    for (const [g, group] of model.groups.entries()) {
      const s = samples[g],
        f = (s.n - 1) / n
      const result = predicted(s, group, implied(group, x), model.k)
      if (!result) return
      for (const [i, row] of result.delta.entries()) {
        const d = result.stats[i] - s.observed[i],
          score = d * s.weights[i] * f
        value += score * d * 0.5
        for (let j = 0; j < x.length; j++) gradient[j] += row[j] * score
      }
    }
    if (!Number.isFinite(value)) return
    return { value, gradient }
  }
}

function sumProduct(out: Matrix, a: Matrix, b: Matrix, f: number) {
  const product = multiply(transpose(a), b)
  for (let i = 0; i < out.length; i++)
    for (let j = 0; j < out.length; j++) out[i][j] += f * product[i][j]
}
const weightRows = (d: Matrix, w: number[]) => d.map((r, i) => r.map((v) => v * w[i]))
function metric(samples: OrdinalSample[], model: Model, n: number) {
  const h = zeros(model.k)
  for (const [g, group] of model.groups.entries()) {
    const s = samples[g]
    const pred = predicted(s, group, implied(group, model.initial), model.k)
    if (!pred) return
    sumProduct(h, pred.delta, weightRows(pred.delta, s.weights), (s.n - 1) / n)
  }
  return positive(h)?.inverse
}

function traceProduct(a: Matrix, b: Matrix) {
  let v = 0
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a.length; j++) v += a[i][j] * b[j][i]
  return v
}
function adjusted(raw: number, df: number, trace: number, trace2: number) {
  const scale = df > 0 ? Math.sqrt(trace2 / df) : 1
  // A rank-one projection has zero shift. Subtracting nearly equal traces
  // can otherwise turn an exact fit into a negative statistic.
  if (df === 1 && scale > 0) return { raw, df, chi: raw / scale, scale }
  const chi = df > 0 && scale > 0 ? (raw - trace) / scale + df : df === 0 ? 0 : NaN
  // An exact fit with a zero shift can lose a few ulps in the subtraction above.
  return { raw, df, chi: raw >= 0 && chi < 0 && chi >= -64 * Number.EPSILON * df ? 0 : chi, scale }
}

// Expand tr(UΓ) and tr((UΓ)²) by group to avoid a dense cross-group weight matrix.
function inference(samples: OrdinalSample[], deltas: Matrix[], n: number, k: number) {
  const h = zeros(k),
    j = zeros(k),
    second = zeros(k)
  let tr = 0,
    tr2 = 0
  for (const [g, s] of samples.entries()) {
    const f = s.n / n,
      d = deltas[g],
      wd = weightRows(d, s.weights)
    if (k) {
      const gwd = multiply(s.gamma, wd)
      sumProduct(h, d, wd, f)
      sumProduct(j, wd, gwd, f)
      sumProduct(second, gwd, weightRows(gwd, s.weights), f)
    }
    tr += d.length
    const wg = weightRows(s.gamma, s.weights)
    tr2 += traceProduct(wg, wg)
  }
  const inv = spd(
    h,
    tx(
      '有序模型信息矩阵非正定，请检查指标与模型识别',
      'The ordinal information matrix is not positive definite. Check indicators and identification',
    ),
  ).inverse
  const prod = k ? multiply(inv, j) : []

  const trace = tr - traceProduct(inv, j),
    trace2 = tr2 - 2 * traceProduct(inv, second) + traceProduct(prod, prod)
  return { trace, trace2, h, j, inv }
}

export function* ordinalContext(data: Data) {
  const samples: OrdinalSample[] = []
  for (const cols of data.data)
    samples.push(yield* ordinalSamplePlan(cols, data.ordinal, data.data.length))
  return context(data, samples)
}

function context(data: Data, samples: OrdinalSample[]) {
  let raw = 0,
    df = 0,
    trace2 = 0
  for (const s of samples) {
    const start = s.observed.length - s.pairs.length
    for (let i = start; i < s.observed.length; i++) {
      df++
      raw += (s.n - 1) * s.weights[i] * s.observed[i] ** 2
      for (let j = start; j < s.observed.length; j++)
        trace2 += s.gamma[i][j] ** 2 * s.weights[i] * s.weights[j]
    }
  }
  const baseline = adjusted(raw, df, df, trace2)
  return { data, samples, baseline }
}

export function fitOrdinal(input: LatentInput | Model, ctx: ReturnType<typeof context>, step = 0) {
  const { samples, data } = ctx,
    n = data.n
  const model = 'initial' in input ? input : design(input, samples, step),
    { groups, k } = model
  const df = samples.reduce((v, s) => v + s.observed.length, -k)
  checkDf(df)
  const result = minimize(model.initial, objective(samples, model, n), {
    metric: k ? metric(samples, model, n) : undefined,
    iterations: 800,
    // Small effects and partial anchors amplify gradient error on the Theta scale.
    tolerance:
      data.p > data.ordinal ||
      (!groups[0].delta && ('initial' in input || input.kind === 'sem' || input.release?.length))
        ? 1e-14
        : 1e-12,
  })
  if (!result.converged)
    throw new Error(
      tx(
        '有序模型未收敛，请检查类别频数、题目相关与定标',
        'The ordinal model failed to converge. Check category counts, item correlations and scaling',
      ),
    )
  const x = result.x,
    fits = groups.map((group) => implied(group, x))
  const estimates = groups.map((group, g) => {
    const pred = predicted(samples[g], group, fits[g], k)
    if (!pred) throw new Error(tx('有序模型的潜在反应方差异常', 'Invalid latent response variance'))
    return pred
  })
  const deltas = estimates.map((e) => e.delta)
  const info = inference(samples, deltas, n, k)
  const vcov = k ? robustCovariance(samples, model, fits, estimates, n, info.j) : []
  const test = adjusted(result.value * 2 * n, df, info.trace, info.trace2)
  const srmr = residualIndex(samples, fits)
  const stats = measures(test, ctx.baseline, n, groups.length, srmr, NaN, k, true)
  return {
    model,
    gradient: result.gradient,
    x,
    fits,
    proper: fits.every((f, g) => admissible(groups[g], f)),
    stats,
    test,
    vcov,
    info,
    deltas,
  }
}

type WeightedFit = ReturnType<typeof fitOrdinal>
/**
 * Compare nested WLSMV models using Satorra’s (2000) delta method. Pass the less constrained fit first.
 *
 * 用 Satorra（2000）的 delta 法比较嵌套的 WLSMV 模型。先传入约束较少的模型拟合结果。
 */
export function ordinalDifference(first: WeightedFit, next: WeightedFit) {
  const df = next.test.df - first.test.df
  if (df <= 0) return [NaN, df, NaN]
  const { h, j, inv } = first.info
  const d1 = first.deltas.flat(),
    d0 = next.deltas.flat(),
    at = transpose(d1)
  let projection = zeros(h.length)
  if (next.model.k) {
    const map = multiply(spd(multiply(at, d1)).inverse, multiply(at, d0))
    const mt = transpose(map)
    projection = multiply(multiply(map, spd(multiply(mt, multiply(h, map))).inverse), mt)
  }
  const q = symmetric(h.length, (a, b) => inv[a][b] - projection[a][b])
  const qj = multiply(q, j)
  const difference = next.test.raw - first.test.raw
  const rounding = 64 * Number.EPSILON * Math.max(1, first.test.raw)
  const { chi } = adjusted(
    difference < 0 && difference >= -rounding ? 0 : difference,
    df,
    traceProduct(q, j),
    traceProduct(qj, qj),
  )
  return [chi, df, chi >= 0 ? c2p(chi, df) : NaN]
}

type Prediction = NonNullable<ReturnType<typeof predicted>>

// The observed Hessian includes weighted residuals times second derivatives of
// model moments. Apply the Theta scale correction before propagating along paths.
function curvature(
  h: Matrix,
  group: Design,
  sample: OrdinalSample,
  fit: Implied,
  pred: Prediction,
  f: number,
) {
  const { delta, stats, sd } = pred
  const d = fit.mean.length
  const directions = derivatives(group, fit).filter((dir) => dir.term.kind !== 'cut')
  const gm = Array<number>(d).fill(0),
    g = zeros(d)
  const scales = zeros(fit.cuts.length, h.length)
  if (!group.delta)
    for (const { term, u, v } of directions) {
      for (let i = 0; i < scales.length; i++) scales[i][term.id] += (u[i] * v[i]) / fit.cov[i][i]
    }
  const scores = stats.map((value, i) => f * sample.weights[i] * (value - sample.observed[i]))
  // For z = x / (σᵢσⱼ), each log-scale derivative involves only a few parameters.
  function normalize(row: number, i: number, j = -1) {
    if (group.delta) return
    const a = scales[i],
      b = scales[j]
    if (!a && !b) return
    const r = scores[row],
      z = stats[row]
    if (a) g[i][i] -= (r * z) / fit.cov[i][i]
    if (b) g[j][j] -= (r * z) / fit.cov[j][j]
    const indices: number[] = []
    for (let k = 0; k < h.length; k++) if (a?.[k] || b?.[k] || delta[row][k]) indices.push(k)
    for (const k of indices)
      for (const l of indices) {
        const ak = a?.[k] ?? 0,
          bk = b?.[k] ?? 0,
          al = a?.[l] ?? 0,
          bl = b?.[l] ?? 0
        h[k][l] -=
          r * (delta[row][k] * (al + bl) + delta[row][l] * (ak + bk) - z * (ak - bk) * (al - bl))
      }
  }
  let m = 0
  for (let i = 0; i < fit.cuts.length; i++)
    for (let j = 0; j < fit.cuts[i].length; j++) {
      normalize(m, i)
      gm[i] -= scores[m++] / sd[i]
    }
  for (const i of sample.continuous) gm[i] += scores[m++]
  for (const i of sample.continuous) g[i][i] += 2 * scores[m++]
  for (const [i, j] of sample.pairs) {
    normalize(m, i, j)
    g[i][j] = g[j][i] = scores[m++] / (sd[i] * sd[j])
  }
  // Each free path b contributes dH[, i] = H[, b.to] H[b.from, i].
  const dirs = directions.map((dir) => ({
    ...dir,
    gu: g.map((row) => dot(row, dir.u)),
    mu: dot(dir.u, gm),
  }))
  for (const a of dirs)
    for (const b of dirs) {
      const s = a.term,
        t = b.term
      if (s.kind !== 'path' && t.kind !== 'path') continue
      const uu = dot(a.u, b.gu)
      let v = 0
      if (t.kind === 'path') {
        v += fit.h[t.j][s.i] * (a.c * b.mu + dot(a.v, b.gu))
        if (s.kind === 'residual') v += (s.i === s.j ? 0.5 : 1) * fit.h[t.j][s.j] * uu
      }
      if (s.kind === 'path') v += b.u[s.j] * (b.c * a.mu + dot(b.v, a.gu)) + b.v[s.j] * uu
      h[s.id][t.id] += v
    }
}

function robustCovariance(
  samples: OrdinalSample[],
  model: Model,
  fits: Implied[],
  estimates: Prediction[],
  n: number,
  meat: Matrix,
) {
  const h = zeros(model.k)
  for (const [g, s] of samples.entries()) {
    const f = (s.n - 1) / n,
      pred = estimates[g]
    sumProduct(h, pred.delta, weightRows(pred.delta, s.weights), f)
    curvature(h, model.groups[g], s, fits[g], pred, f)
  }
  const inv = spd(
    h,
    tx(
      '有序模型的观测信息矩阵非正定，请检查模型识别与稀疏类别',
      'The observed information matrix is not positive definite. Check identification and sparse categories',
    ),
  ).inverse
  return multiply(multiply(inv, meat), inv).map((row) => row.map((v) => v / (n - samples.length)))
}
