import { tx } from '../../locale.ts'
import { z2p } from '../distribution/z.ts'
import { gramKernel } from '../kernels.ts'
import { dot, symmetric, zeros } from '../matrix.ts'
import {
  cells,
  density,
  ordinalColumn,
  pairCounts,
  pairPlan,
  pairTask,
  polychoric,
  polychoricSolver,
  type OrdinalColumn,
  type PairJob,
} from '../ordinal.ts'
import { threads, type Input, type Phase, type Plan } from '../parallel/jobs.ts'
import { runSync } from '../parallel/sync.ts'
import { wasm } from '../wasm.ts'
import type { Columns, Edge } from './data.ts'
import { sequence } from './model.ts'

type Influence =
  | { codes: Uint8Array; byLevel: number[] }
  | { x: Uint8Array; y: Uint8Array; table: number[][] }
  | { values: Float64Array }
  | { x: Float64Array; y: Float64Array; offset: number }

function fill(column: Influence, start: number, out: Float64Array) {
  if ('values' in column) out.set(column.values.subarray(start, start + out.length))
  else if ('codes' in column) {
    const { codes, byLevel } = column
    for (let r = 0; r < out.length; r++) out[r] = byLevel[codes[start + r]]
  } else if ('table' in column) {
    const { x, y, table } = column
    for (let r = 0; r < out.length; r++) out[r] = table[x[start + r]][y[start + r]]
  } else {
    const { x, y, offset } = column
    for (let r = 0; r < out.length; r++) out[r] = x[start + r] * y[start + r] - offset
  }
}

function cutInfluence(x: OrdinalColumn) {
  return x.thresholds.map((t, k) => {
    const p = z2p(t),
      f = density(t)

    const below = (1 - p) / f,
      above = -p / f
    const byLevel = x.counts.map((_, level) => (level <= k ? below : above))
    return { byLevel, codes: x.codes }
  })
}

type Cut = ReturnType<typeof cutInfluence>[number]
function orderedPair(x: OrdinalColumn, y: OrdinalColumn, left: Cut[], right: Cut[]) {
  const freq = pairCounts(x, y)
  if (freq.length === 2 && freq[0].length === 2 && freq.flat().filter((z) => !z).length >= 2)
    throw new Error(
      tx(
        '二分类指标完全相关，请检查重复题或反向题',
        'Binary indicators are perfectly correlated. Check duplicate or reversed items',
      ),
    )
  const rho = Math.max(-0.999, Math.min(0.999, polychoric(x, y, 'binary', freq)))
  const { table, derivative } = cells(x.thresholds, y.thresholds, rho)
  const n = x.codes.length,
    v = Math.sqrt(1 - rho * rho)
  const a = left.map(() => 0),
    b = right.map(() => 0)
  let info = 0
  function cross(t: number[], k: number, s: number[], l: number, scale: number, weights: number[]) {
    if (k < 0 || k >= t.length) return
    const hi = l === s.length ? 1 : z2p((s[l] - rho * t[k]) / v)
    const lo = l === 0 ? 0 : z2p((s[l - 1] - rho * t[k]) / v)
    weights[k] += scale * density(t[k]) * (hi - lo)
  }
  for (let i = 0; i < freq.length; i++)
    for (let j = 0; j < freq[i].length; j++) {
      const count = freq[i][j]
      if (!count) continue
      const p = Math.max(table[i][j], Number.EPSILON)
      const score = derivative[i][j] / p,
        w = (count * score) / p
      info += count * score * score
      cross(x.thresholds, i, y.thresholds, j, w, a)
      cross(x.thresholds, i - 1, y.thresholds, j, -w, a)
      cross(y.thresholds, j, x.thresholds, i, w, b)
      cross(y.thresholds, j - 1, x.thresholds, i, -w, b)
      table[i][j] = score * n
    }
  // Adjust the correlation score for both estimated margins. All observations
  // in a cell share the same threshold influences.
  for (let i = 0; i < x.counts.length; i++)
    for (let j = 0; j < y.counts.length; j++) {
      let value = table[i][j]
      for (let k = 0; k < a.length; k++) value -= a[k] * left[k].byLevel[i]
      for (let k = 0; k < b.length; k++) value -= b[k] * right[k].byLevel[j]
      table[i][j] = value / info
    }
  return { value: rho, table }
}

// Polyserial likelihood uses the probability between adjacent thresholds given the continuous value.
function mixedPair(x: OrdinalColumn, cut: Cut[], centered: Float64Array, variance: number) {
  const sd = Math.sqrt(variance),
    z = centered.map((v) => v / sd),
    n = z.length,
    t = x.thresholds
  const influence = new Float64Array(n),
    weights = t.map(() => 0)
  let location = 0,
    spread = 0
  function evaluate(r: number, collect = false) {
    const v = Math.sqrt(1 - r * r),
      cube = v ** 3
    let sum = 0,
      info = 0
    for (let i = 0; i < n; i++) {
      const k = x.codes[i]
      const a = k === 0 ? -Infinity : (t[k - 1] - r * z[i]) / v
      const b = k === t.length ? Infinity : (t[k] - r * z[i]) / v
      // Subtract upper tails when both limits lie above the mean.
      const prob = a > 0 ? z2p(-a) - z2p(-b) : z2p(b) - z2p(a)
      if (!(prob > 0)) return
      const fa = density(a) / prob,
        fb = density(b) / prob
      const da = k === 0 ? 0 : (r * t[k - 1] - z[i]) / cube
      const db = k === t.length ? 0 : (r * t[k] - z[i]) / cube
      const score = fb * db - fa * da
      const second =
        (k === t.length ? 0 : fb * (t[k] / cube - b * db * db)) -
        (k === 0 ? 0 : fa * (t[k - 1] / cube - a * da * da)) +
        (3 * r * score) / (v * v)
      sum += score
      info += score * score - second
      if (!collect) continue
      const left = k === 0 ? 0 : fa * ((score + a * da) / v - r / cube)
      const right = k === t.length ? 0 : fb * ((score + b * db) / v - r / cube)
      if (k > 0) weights[k - 1] -= left
      if (k < t.length) weights[k] += right
      const h = (fb - fa) / v - r * (right - left)
      location -= h / sd
      spread -= (h * z[i]) / (2 * variance)
      influence[i] = score * n
    }
    return { sum, info }
  }

  // Likelihood values round to a plateau before its derivative reaches zero.
  // Bracket the score root and bisect when a Newton step would leave the interval.
  const bound = 0.999
  let low = -bound,
    high = bound,
    rho = 0,
    converged = false
  for (let iter = 0; iter < 64; iter++) {
    const result = evaluate(rho)
    if (!result) {
      if (rho > 0) high = rho
      else low = rho
      rho = (low + high) / 2
      continue
    }
    const { sum, info } = result
    if (sum > 0) low = rho
    else high = rho
    const next = Math.max(-bound, Math.min(bound, rho + sum / info))
    if (info > 0 && Number.isFinite(info) && Math.abs(next - rho) < 1e-15) {
      converged = true
      break
    }
    rho = info > 0 && next > low && next < high ? next : (low + high) / 2
  }
  const result = converged && evaluate(rho, true)
  if (!result)
    throw new Error(
      tx('无法估计有序题与连续变量的相关', 'Could not estimate the polyserial correlation'),
    )
  const { info } = result
  for (let i = 0; i < n; i++) {
    const dv = centered[i] ** 2 - variance
    let value = influence[i] - location * centered[i] - spread * dv
    for (let j = 0; j < t.length; j++) value -= weights[j] * cut[j].byLevel[x.codes[i]]
    influence[i] = (sd * value) / info + (rho * dv) / (2 * sd)
  }
  return { value: rho * sd, scores: influence }
}

function wlsSolver(
  { items, centered, variance }: Extract<PairJob, { mode: 'wls' }>,
  inf = items.map(cutInfluence),
) {
  return (i: number, j: number) =>
    i < items.length
      ? orderedPair(items[i], items[j], inf[i], inf[j])
      : mixedPair(items[j], inf[j], centered[i - items.length], variance[i - items.length])
}

function* plan(columns: Columns, count: number, groups: number) {
  const p = columns.length,
    n = columns[0].length,
    items = columns.slice(0, count).map(ordinalColumn)
  const cuts = items.map((x) => x.thresholds)
  const q = cuts.flat().length + 2 * (p - count) + (p * (p - 1)) / 2
  // Ordered pairs retain small lookup tables. Only mixed pairs require
  // persistent case-wise scores. Budget dense matrices separately from panels.
  const continuousCount = p - count
  const entries = (groups + 3) * q * q + n * continuousCount * (count + 1)
  if (entries > 32_000_000)
    throw new Error(
      tx(
        '有序题的权重矩阵过大，请减少指标、组数或样本量',
        'The weight matrix is too large. Reduce the number of indicators, groups or cases',
      ),
    )
  const mean = columns.map((x, i) => (i < count ? 0 : x.reduce((s, v) => s + v, 0) / n))
  const dev = columns.map((x, i) => (i < count ? x : x.map((v) => v - mean[i])))
  const cov = zeros(p)
  for (let i = 0; i < p; i++) cov[i][i] = i < count ? 1 : dot(dev[i], dev[i]) / n
  const continuous = sequence(p - count, count)
  const inf = items.map(cutInfluence)
  const centered = dev.slice(count)
  const vectors: Influence[] = [
    ...inf.flat(),
    ...centered.map((values) => ({ values })),
    ...continuous.map((i) => ({ x: dev[i], y: dev[i], offset: cov[i][i] })),
  ]
  const pairs: Edge[] = []
  const base = vectors.length
  const model: PairJob = {
    kind: 'ordinal',
    mode: 'wls',
    items,
    centered,
    variance: continuous.map((i) => cov[i][i]),
  }
  yield* pairPlan(model, wlsSolver(model, inf), (i, j, k, pair) => {
    pairs[k] = [i, j]
    cov[i][j] = cov[j][i] = pair.value
    if (pair.table) vectors[base + k] = { x: items[i].codes, y: items[j].codes, table: pair.table }
    else if (pair.scores) vectors[base + k] = { values: pair.scores }
  })
  for (let j = count; j < p; j++)
    for (let i = j + 1; i < p; i++) {
      pairs.push([i, j])
      cov[i][j] = cov[j][i] = dot(dev[i], dev[j]) / n
      vectors.push({ x: dev[i], y: dev[j], offset: cov[i][j] })
    }
  return { mean, cov, n, cuts, pairs, continuous, vectors, q }
}

type Sample = ReturnType<typeof plan> extends Plan<infer T> ? T : never
function finish({ mean, cov, n, cuts, pairs, continuous, q }: Sample, sums: Float64Array) {
  const gamma = symmetric(q, (i, j) => sums[(i * (i + 1)) / 2 + j] / n)
  const weights = gamma.map((r, i) => 1 / r[i])
  if (!weights.every((v) => v > 0 && Number.isFinite(v)))
    throw new Error(
      tx(
        '有序题的权重不可估，请检查稀疏类别、常数列或重复变量',
        'Ordinal weights are not estimable. Check for sparse categories, constant columns or duplicates',
      ),
    )
  const observed = [
    ...cuts.flat(),
    ...mean.slice(cuts.length),
    ...continuous.map((i) => cov[i][i]),
    ...pairs.map(([i, j]) => cov[i][j]),
  ]
  return { mean, cov, n, cuts, pairs, continuous, gamma, weights, observed }
}
// Influence columns have zero population mean. Match the summation order of centeredProduct.
function influenceProduct(a: Float64Array, b: Float64Array) {
  let sum = 0
  for (let start = 0; start < a.length; start += 128) {
    const end = Math.min(start + 128, a.length)
    let part = 0,
      i = start
    for (; i + 3 < end; i += 4) {
      part += a[i] * b[i] + a[i + 1] * b[i + 1] + (a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3])
    }
    for (; i < end; i++) part += a[i] * b[i]
    sum += part
  }
  return sum
}

function accumulator(q: number) {
  const sums = new Float64Array((q * (q + 1)) / 2),
    correction = new Float64Array(sums.length)
  function add(t: number, x: number) {
    const value = x - correction[t],
      next = sums[t] + value
    correction[t] = next - sums[t] - value
    sums[t] = next
  }
  return { sums, add }
}

type GramJob = { kind: 'ordinal'; mode: 'gram'; vectors: Influence[]; n: number; width: number }
export type OrdinalJob = PairJob | GramJob

function gramTask({ n, width, vectors }: GramJob) {
  const q = vectors.length
  const length = (q * (q + 1)) / 2
  const pair = 8 * (width * q + ((width * q) % 2))
  const out = pair + width * 16
  const kernel = n * q * q >= 1_000_000 ? wasm(gramKernel, out + length * 8, 'gram') : undefined
  const block = kernel
    ? new Float64Array(kernel.memory.buffer, kernel.base, width * q)
    : new Float64Array(width * q)
  const partial = kernel
    ? new Float64Array(kernel.memory.buffer, kernel.base + out, length)
    : new Float64Array(length)
  const buffers = vectors.map((_, j) => block.subarray(j * width, (j + 1) * width))
  return (start: number) => {
    const size = Math.min(width, n - start)
    const rows = size === width ? buffers : buffers.map((a) => a.subarray(0, size))
    for (let j = 0; j < q; j++) fill(vectors[j], start, rows[j])
    if (kernel) {
      kernel.gram(kernel.base, kernel.base + pair, kernel.base + out, size, width, q)
    } else {
      for (let i = 0, t = 0; i < q; i++)
        for (let j = 0; j <= i; j++) partial[t++] = influenceProduct(rows[i], rows[j])
    }
    return partial
  }
}

export function ordinalTask(model: OrdinalJob) {
  if (model.mode !== 'gram')
    return pairTask(model, model.mode === 'wls' ? wlsSolver(model) : polychoricSolver(model))
  const run = gramTask(model)
  // Do not clone the whole Wasm heap into the message.
  return (input: Input) => run(new Uint32Array(input)[0]).slice()
}

export function* ordinalSamplePlan(columns: Columns, count: number, groups: number) {
  const task = yield* plan(columns, count, groups)
  const { n, q, vectors } = task
  const { sums, add } = accumulator(q)
  const width = Math.min(n, 8192, Math.floor(4_194_304 / q))
  const model: GramJob = { kind: 'ordinal', mode: 'gram', vectors, n, width }
  const panels = Math.ceil(n / width)
  // Include column codes, lookup tables, continuous scores, model copies and pending replies.
  const bytes = n * (count + 8 * task.continuous.length * (count + 1)) + q * 1024
  const workers = threads(
    (n * q * q) / 1_000_000_000,
    2 * bytes + width * (q + 2) * 8 + (panels + 2) * sums.byteLength,
    panels,
  )
  function merge(partial: Float64Array) {
    for (let t = 0; t < sums.length; t++) add(t, partial[t])
  }
  if (workers === 1) {
    const run = gramTask(model)
    for (let start = 0; start < n; start += width) merge(run(start))
  } else {
    let start = 0,
      read = 0
    const ready = new Map<number, Float64Array>()
    let local: ReturnType<typeof gramTask> | undefined
    yield {
      model,
      workers,
      next() {
        if (start >= n) return
        const offset = start
        start += width
        return {
          input: new Uint32Array([offset]).buffer,
          finish(result) {
            ready.set(
              offset,
              result instanceof Float64Array ? result : (local ??= gramTask(model))(offset).slice(),
            )
            // Preserve compensated sums in the original row order even after local replay.
            for (let partial = ready.get(read); partial; partial = ready.get(read)) {
              merge(partial)
              ready.delete(read)
              read += width
            }
          },
        }
      },
    } satisfies Phase
  }
  return finish(task, sums)
}

export function ordinalSample(columns: Columns, count: number, groups: number) {
  return runSync(ordinalSamplePlan(columns, count, groups))
}

export type OrdinalSample = ReturnType<typeof ordinalSample>
