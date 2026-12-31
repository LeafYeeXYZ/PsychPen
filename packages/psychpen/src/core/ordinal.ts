import { tx } from '../locale.ts'
import { p2z, z2p } from './distribution/z.ts'
import { identity, matrix, type Matrix } from './matrix.ts'
import { threads, type Input, type Plan } from './parallel/jobs.ts'
import { runSync } from './parallel/sync.ts'

export const density = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI)
export const normalQuantile = p2z

export function ordinalColumn(values: ArrayLike<number>) {
  const distinct = new Set<number>()
  for (let i = 0; i < values.length && distinct.size <= 8; i++) distinct.add(values[i])
  const levels = [...distinct].toSorted((a, b) => a - b)
  if (levels.length < 2 || levels.length > 8)
    throw new Error(
      tx('有序题应有 2 至 8 个有效类别', 'Ordinal items need 2–8 observed categories'),
    )
  const counts = levels.map(() => 0)
  const codes = new Uint8Array(values.length)
  for (let row = 0; row < values.length; row++) {
    const i = levels.indexOf(values[row])
    counts[i]++
    codes[row] = i
  }
  return { codes, counts, thresholds: thresholds(counts, values.length) }
}
export type OrdinalColumn = ReturnType<typeof ordinalColumn>

function thresholds(counts: number[], n: number) {
  let total = 0
  return counts.slice(0, -1).map((v) => {
    total += v
    if (!(total > 0 && total < n))
      throw new Error(
        tx(
          '有序类别过于稀疏，校正后的边际概率无效，请合并类别或增加样本',
          'Sparse categories give invalid adjusted marginal probabilities. Combine categories or add observations',
        ),
      )
    return normalQuantile(total / n)
  })
}

// Substituting ρ = sin θ in Plackett’s identity keeps the integrand bounded at both endpoints.
const nodes = [
  0.09501250983763744, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438,
  0.755404408355003, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499,
]
const weights = [
  0.1894506104550685, 0.1826034150449236, 0.16915651939500254, 0.14959598881657674,
  0.12462897125553388, 0.09515851168249279, 0.06225352393864789, 0.027152459411754096,
]
export function bivariate(x: number, y: number, rho: number, px = z2p(x), py = z2p(y)) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || rho === 0) return px * py
  const angle = Math.asin(rho)
  const cross = x * y,
    squares = (x * x + y * y) / 2
  function integrate(start: number, end: number): number {
    const mid = (start + end) * 0.5,
      half = (end - start) * 0.5
    if (Math.abs(half) > 0.32 * (Math.PI / 2 - Math.abs(mid)))
      return integrate(start, mid) + integrate(mid, end)
    let sum = 0
    for (let i = 0; i < nodes.length; i++) {
      const a = Math.sin(mid + half * nodes[i]),
        b = Math.sin(mid - half * nodes[i])
      sum +=
        weights[i] *
        (Math.exp((a * cross - squares) / (1 - a * a)) +
          Math.exp((b * cross - squares) / (1 - b * b)))
    }
    return half * sum
  }
  if (rho >= 1) return Math.min(px, py)
  if (rho <= -1) return Math.max(0, px + py - 1)
  return Math.max(0, Math.min(px, py, px * py + integrate(0, angle) / (2 * Math.PI)))
}
export function jointDensity(x: number, y: number, rho: number) {
  const v = 1 - rho * rho
  return Math.exp((rho * x * y - (x * x + y * y) / 2) / v) / (2 * Math.PI * Math.sqrt(v))
}

/**
 * Return cell probabilities and their derivatives with respect to ρ for two sets of finite thresholds.
 *
 * 根据两组有限阈值，返回各单元格的概率及其对 ρ 的导数。
 */
export function cells(x: number[], y: number[], rho: number) {
  const px = x.map(z2p),
    py = y.map(z2p)
  const table = matrix(x.length + 1, y.length + 1, (i, j) => {
    if (i === x.length) return py[j] ?? 1
    if (j === y.length) return px[i]
    return bivariate(x[i], y[j], rho, px[i], py[j])
  })
  const derivative = matrix(x.length + 1, y.length + 1, (i, j) =>
    i < x.length && j < y.length ? jointDensity(x[i], y[j], rho) : 0,
  )
  for (const a of [table, derivative]) {
    for (let i = x.length; i >= 0; i--)
      for (let j = y.length; j >= 0; j--) {
        if (i) a[i][j] -= a[i - 1][j]
        if (j) a[i][j] -= a[i][j - 1]
        if (i && j) a[i][j] += a[i - 1][j - 1]
      }
  }
  return { table, derivative }
}

export function pairCounts(x: OrdinalColumn, y: OrdinalColumn) {
  const counts = matrix(x.counts.length, y.counts.length, () => 0)
  for (let r = 0; r < x.codes.length; r++) counts[x.codes[r]][y.codes[r]]++
  return counts
}

const polychoricBound = 0.999999
const polyserialBound = 0.999

export function polychoric(
  x: OrdinalColumn,
  y: OrdinalColumn,
  correction: 'none' | 'local' | 'binary' = 'none',
  observed?: number[][],
) {
  const n = x.codes.length
  // The influence function needs the original counts even if empty cells are adjusted.
  const counts = observed ? observed.map((row) => row.slice()) : pairCounts(x, y)
  let a = x.thresholds,
    b = y.thresholds
  if (correction === 'local') {
    for (const row of counts) for (let j = 0; j < row.length; j++) if (!row[j]) row[j] = 0.5
    a = thresholds(
      counts.map((row) => row.reduce((s, v) => s + v, 0)),
      n,
    )
    b = thresholds(
      y.counts.map((_, j) => counts.reduce((s, row) => s + row[j], 0)),
      n,
    )
  }
  if (
    correction === 'binary' &&
    counts.length === 2 &&
    counts[0].length === 2 &&
    counts.some((row) => row.includes(0))
  ) {
    // Opposite adjustments on the two diagonals preserve both margins.
    const offset = counts[0][0] === 0 || counts[1][1] === 0 ? 0.5 : -0.5
    counts[0][0] += offset
    counts[1][1] += offset
    counts[0][1] -= offset
    counts[1][0] -= offset
  }
  function score(rho: number) {
    const { table, derivative } = cells(a, b, rho)
    let sum = 0
    for (let i = 0; i < counts.length; i++)
      for (let j = 0; j < counts[i].length; j++)
        if (counts[i][j] > 0)
          sum += (counts[i][j] * derivative[i][j]) / Math.max(table[i][j], 1e-100)
    return sum
  }
  // Bisection keeps the root bracketed if a secant step overshoots.
  let low = -polychoricBound,
    high = polychoricBound,
    rho = 0,
    previous = 0,
    last = 0
  for (let t = 0; t < 64; t++) {
    const value = score(rho)
    if (value === 0) return rho
    if (value > 0) low = rho
    else high = rho
    if (high - low < 1e-14) break
    const next = rho - (value * (rho - previous)) / (value - last)
    if (t > 0 && Math.abs(next - rho) < 1e-14 && Math.abs(value) < 1e-13 * n) return rho
    previous = rho
    last = value
    rho = t < 12 && next > low && next < high ? next : (low + high) / 2
  }
  return (low + high) / 2
}

// Polyserial likelihood uses the probability between adjacent thresholds given the continuous value.
export function polyserial(
  x: OrdinalColumn,
  z: Float64Array,
  collect?: (i: number, left: number, right: number, h: number, score: number) => void,
) {
  const n = z.length,
    t = x.thresholds
  function evaluate(r: number, save = false) {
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
      if (!save || !collect) continue
      const left = k === 0 ? 0 : fa * ((score + a * da) / v - r / cube)
      const right = k === t.length ? 0 : fb * ((score + b * db) / v - r / cube)
      collect(i, left, right, (fb - fa) / v - r * (right - left), score)
    }
    return { sum, info }
  }

  // Likelihood values round to a plateau before its derivative reaches zero.
  // Bracket the score root and bisect when a Newton step would leave the interval.
  const bound = polyserialBound
  let low = -bound,
    high = bound,
    rho = 0,
    solution: { sum: number; info: number } | undefined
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
      solution = result
      break
    }
    rho = info > 0 && next > low && next < high ? next : (low + high) / 2
  }
  const result = solution && collect ? evaluate(rho, true) : solution
  if (!result)
    throw new Error(
      tx('无法估计有序题与连续变量的相关', 'Could not estimate the polyserial correlation'),
    )
  return { rho, info: result.info }
}

export type PairJob = {
  kind: 'ordinal'
  items: OrdinalColumn[]
} & (
  | { mode: 'polychoric'; correction: 'local' | 'none'; standardized?: Float64Array[] }
  | { mode: 'wls'; centered: Float64Array[]; variance: number[] }
)

type Pair = { value: number; table?: Matrix; scores?: Float64Array }
type Solve = (i: number, j: number) => Pair

export function polychoricSolver({
  items,
  correction,
  standardized = [],
}: Extract<PairJob, { mode: 'polychoric' }>): Solve {
  return (i, j) => {
    const ordered = i < items.length
    const rho = ordered
      ? polychoric(items[i], items[j], correction)
      : polyserial(items[j], standardized[i - items.length]).rho
    if (
      standardized.length &&
      Math.abs(rho) >= (ordered ? polychoricBound : polyserialBound) - 1e-14
    )
      throw new Error(
        tx(
          '混合矩阵中的相关估计达到边界，请检查重复题或类别分离',
          'A mixed matrix correlation reached its bound. Check for duplicate items or separation',
        ),
      )
    return { value: rho }
  }
}

// One estimate per pair. WLSMV also needs a table of at most 8 × 8 cells or one score per row.
function stride(model: PairJob, mixed: boolean) {
  return model.mode === 'polychoric' ? 1 : mixed ? model.items[0].codes.length + 1 : 65
}

export function pairTask(model: PairJob, solve: Solve) {
  return (input: Input) => {
    const ids = new Uint32Array(input)
    const width = stride(model, ids[0] >= model.items.length)
    const out = new Float64Array(width * (ids.length / 2))
    for (let k = 0, offset = 0; k < ids.length; k += 2, offset += width) {
      const pair = solve(ids[k], ids[k + 1])
      out[offset] = pair.value
      if (pair.table) out.set(pair.table.flat(), offset + 1)
      if (pair.scores) out.set(pair.scores, offset + 1)
    }
    return out
  }
}

export function* pairPlan(
  model: PairJob,
  solve: Solve,
  save: (i: number, j: number, k: number, pair: Pair) => void,
): Plan<void> {
  const { items } = model
  const count = items.length
  if (!count) return
  const n = items[0].codes.length
  const continuous =
    model.mode === 'wls' ? model.centered.length : (model.standardized?.length ?? 0)
  const ordered = (count * (count - 1)) / 2
  const mixed = count * continuous
  // Polyserial fits evaluate a likelihood per observation, while polychorics fit cell counts.
  const levels = items.reduce((s, x) => s + x.thresholds.length, 0) / count
  const work = (mixed * n) / 120_000 + ordered * (n / 35_000_000 + levels ** 2 / 25_000)
  const workers = threads(
    work,
    n * (2 * count + (mixed ? 16 * continuous + 40 : 0)),
    mixed + Math.ceil(ordered / 16),
  )
  const p = count + continuous
  let i = 1,
    j = 0,
    k = 0
  function advance() {
    k++
    if (++i === p) i = ++j + 1
  }
  if (workers < 2) {
    while (i < p && j < count) {
      save(i, j, k, solve(i, j))
      advance()
    }
    return
  }
  yield {
    model,
    workers,
    next() {
      if (i >= p || j >= count) return
      const first = k
      const ids: number[] = []
      const isMixed = i >= count
      do {
        ids.push(i, j)
        advance()
      } while (!isMixed && i < count && ids.length < 32)
      const width = stride(model, isMixed)
      return {
        input: new Uint32Array(ids).buffer,
        finish(result) {
          for (let h = 0; h < ids.length; h += 2) {
            const a = ids[h],
              b = ids[h + 1],
              index = first + h / 2
            if (!(result instanceof Float64Array)) {
              save(a, b, index, solve(a, b))
              continue
            }
            const start = (h / 2) * width
            const pair: Pair = { value: result[start] }
            if (model.mode === 'wls' && isMixed)
              pair.scores = result.subarray(start + 1, start + width)
            else if (model.mode === 'wls') {
              const cols = items[b].counts.length
              pair.table = matrix(
                items[a].counts.length,
                cols,
                (r, c) => result[start + 1 + r * cols + c],
              )
            }
            save(a, b, index, pair)
          }
        },
      }
    },
  }
}

export function* polyMatrixPlan(columns: ArrayLike<number>[]) {
  const items = columns.map(ordinalColumn)
  const local = items.some((x) => x.counts.length !== items[0].counts.length)
  const model: PairJob = {
    kind: 'ordinal',
    mode: 'polychoric',
    items,
    correction: local ? 'local' : 'none',
  }
  const r = identity(items.length)
  yield* pairPlan(model, polychoricSolver(model), (i, j, _k, pair) => {
    r[i][j] = r[j][i] = pair.value
  })
  return r
}

export function polyMatrix(columns: ArrayLike<number>[]) {
  return runSync(polyMatrixPlan(columns))
}
