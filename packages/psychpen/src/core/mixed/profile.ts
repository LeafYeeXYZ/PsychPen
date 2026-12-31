import { tx } from '../../locale.ts'
import { dot, positive, symmetric, zeros } from '../matrix.ts'
import { mixedWorkspace } from './accelerate.ts'
import type { Design } from './design.ts'

// Block sums limit roundoff when millions of rows contribute to a small matrix.
function mergeBlock(total: number[][], block: number[][]) {
  for (let j = 0; j < total.length; j++)
    for (let k = 0; k <= j; k++) {
      total[j][k] += block[j][k]
      block[j][k] = 0
    }
}

// Conditioning on the previous observation whitens irregular AR(1) data without a dense matrix.
function crossProducts(data: Design, rho: number, reuse?: Float64Array) {
  const {
    columns,
    groups: { order, begin, count },
    time,
    random,
  } = data
  const m = columns.length
  const cross = zeros(m),
    block = data.n > 16384 ? zeros(m) : cross,
    row = new Float64Array(m)
  // Each group stores the distinct entries of Z′R⁻¹Z followed by Z′R⁻¹[X, y].
  const stride = 3 + (random ? 2 * m : m)
  const local = reuse ? reuse.fill(0) : new Float64Array(stride * count)
  let logdet = 0,
    logBlock = 0
  for (let g = 0; g < count; g++) {
    const base = g * stride,
      a = base + 3,
      b = a + m
    for (let k = begin[g]; k < begin[g + 1]; k++) {
      const i = order[k],
        prev = k === begin[g] ? i : order[k - 1]
      const r = time && i !== prev ? rho ** (time[i] - time[prev]) : 0
      const v = (1 - r) * (1 + r),
        w = 1 / Math.sqrt(v)
      logBlock += Math.log(v)
      const z0 = (1 - r) * w,
        z1 = random ? (random.x[i] - r * random.x[prev]) * w : 0
      local[base] += z0 * z0
      local[base + 1] += z0 * z1
      local[base + 2] += z1 * z1
      for (let j = 0; j < m; j++) {
        const col = columns[j],
          value = (col[i] - r * col[prev]) * w
        row[j] = value
        local[a + j] += z0 * value
        if (random) local[b + j] += z1 * value
        for (let h = 0; h <= j; h++) block[j][h] += value * row[h]
      }
      if (block !== cross && ((k & 511) === 511 || k + 1 === data.n)) {
        mergeBlock(cross, block)
        logdet += logBlock
        logBlock = 0
      }
    }
  }
  return { local, stride, cross, logdet: logdet + logBlock, rho }
}

// For fixed residual correlation, each group needs only Z′V⁻¹Z and Z′V⁻¹[X, y].
// REML subtracts U(X′V⁻¹X)⁻¹U′ from the first term, where U = Z′V⁻¹X.
function covarianceScore(
  { random, p, d, reml }: Design,
  { local, stride }: ReturnType<typeof crossProducts>,
  x: number[],
  fit: {
    beta: number[]
    inverse: number[][]
    sigma2: number
    g00: number
    g01: number
    g11: number
  },
) {
  const { beta, inverse, sigma2, g00, g01, g11 } = fit
  const [a, b = 0, c = 0] = random ? x : [x[0]]
  const u = new Float64Array(p),
    v = new Float64Array(p)
  let q00 = 0,
    q01 = 0,
    q11 = 0
  for (let i = 0; i < local.length; i += stride) {
    const s = local[i],
      t = local[i + 1],
      w = local[i + 2]
    const det = Math.max(0, s * w - t * t)
    const h = 1 + g00 * s + 2 * g01 * t + g11 * w + g00 * c * c * det
    q00 += (s + g11 * det) / h
    q01 += (t - g01 * det) / h
    q11 += (w + g00 * det) / h
    // Use the adjugate for (I + Z′R⁻¹ZG)⁻¹ to avoid cancellation at large variances.
    const l00 = (1 + t * g01 + w * g11) / h,
      l01 = -(s * g01 + t * g11) / h
    const l10 = -(t * g00 + w * g01) / h,
      l11 = (1 + s * g00 + t * g01) / h
    let e0 = 0,
      e1 = 0
    for (let j = p; j >= 0; j--) {
      const r = local[i + 3 + j],
        z = random ? local[i + 4 + p + j] : 0
      const first = l00 * r + l01 * z,
        second = l10 * r + l11 * z
      if (j === p) {
        e0 = first
        e1 = second
      } else {
        u[j] = first
        v[j] = second
        e0 -= first * beta[j]
        e1 -= second * beta[j]
      }
    }
    q00 -= (e0 * e0) / sigma2
    q01 -= (e0 * e1) / sigma2
    q11 -= (e1 * e1) / sigma2
    if (reml)
      for (let j = 0; j < p; j++) {
        const row = inverse[j]
        let pu = 0,
          pv = 0
        for (let k = 0; k < p; k++) {
          pu += row[k] * u[k]
          pv += row[k] * v[k]
        }
        q00 -= pu * u[j]
        q01 -= pu * v[j]
        q11 -= pv * v[j]
      }
  }
  const scale = 2 / d
  return random
    ? [scale * (q00 * a + q01 * b), scale * (q01 * a + q11 * b), scale * q11 * c]
    : [scale * q00 * a]
}

// For r = ρ^gap, the derivative of (a − rb)/√(1 − r²) is (ra − b)/(1 − r²)^(3/2).
// The quadratic form includes conditional random-effect covariance and, for REML,
// the fixed-effect projection.
function arScore(
  { groups: { order, begin, count }, columns, time, random, reml, p, d }: Design,
  {
    beta,
    inverse,
    sigma2,
    rho,
  }: { beta: number[]; inverse: number[][]; sigma2: number; rho: number },
  best: Float64Array,
  conditional: Float64Array,
) {
  if (!time) return 0
  const m = p + 1
  const left = new Float64Array(p),
    right = new Float64Array(p)
  let total = 0,
    lastGap = -1,
    r = 0,
    dr = 0
  for (let g = 0; g < count; g++) {
    const u = 2 * g * m,
      v = u + m
    const d00 = conditional[3 * g],
      d01 = conditional[3 * g + 1],
      d11 = conditional[3 * g + 2]
    for (let k = begin[g] + 1; k < begin[g + 1]; k++) {
      const i = order[k],
        prev = order[k - 1]
      const gap = time[i] - time[prev]
      if (gap !== lastGap) {
        r = rho ** gap
        dr = gap * rho ** (gap - 1) * (1 - rho) * (1 + rho)
        lastGap = gap
      }
      const variance = (1 - r) * (1 + r)
      const z = 1 - r
      const a = random ? random.x[i] - r * random.x[prev] : 0
      const b = random ? r * random.x[i] - random.x[prev] : 0
      let product = -z * z * d00 + z * (b - a) * d01 + a * b * d11
      let e = 0,
        f = 0
      for (let j = p; j >= 0; j--) {
        const col = columns[j]
        const l = col[i] - r * col[prev] - z * best[u + j] - a * best[v + j]
        const h = r * col[i] - col[prev] + z * best[u + j] - b * best[v + j]
        if (j === p) {
          e = l
          f = h
        } else {
          left[j] = l
          right[j] = h
          e -= beta[j] * l
          f -= beta[j] * h
        }
      }
      product += (e * f) / sigma2
      if (reml) for (let j = 0; j < p; j++) product += left[j] * dot(inverse[j], right)
      total += (dr * (product / variance - r)) / variance
    }
  }
  return (2 * total) / d
}

// Large random effects cause cancellation in the Woodbury subtraction. Instead,
// stack the whitened residuals W(X − ZB) over the penalized random effects L⁻¹B.
function projectedGram(
  info: number[][],
  data: Design,
  best: Float64Array,
  rho: number,
  a: number,
  b: number,
  c: number,
) {
  const {
    columns,
    groups: { order, begin, count },
    random,
    time,
  } = data
  const m = columns.length
  const row = new Float64Array(m)
  const block = data.n > 16384 ? zeros(m) : info
  const add = () => {
    for (let j = 0; j < m; j++) for (let k = 0; k <= j; k++) block[j][k] += row[j] * row[k]
  }
  for (let g = 0; g < count; g++) {
    const u = 2 * g * m,
      v = u + m
    for (let j = 0; j < m; j++) row[j] = best[u + j] / a
    add()
    if (random) {
      for (let j = 0; j < m; j++) row[j] = (best[v + j] - b * row[j]) / c
      add()
    }
    for (let k = begin[g]; k < begin[g + 1]; k++) {
      const i = order[k],
        prev = k === begin[g] ? i : order[k - 1]
      const r = time && k !== begin[g] ? rho ** (time[i] - time[prev]) : 0
      const w = 1 / Math.sqrt((1 - r) * (1 + r))
      const z = random ? random.x[i] - r * random.x[prev] : 0
      for (let j = 0; j < m; j++) {
        const col = columns[j]
        row[j] = (col[i] - r * col[prev] - (1 - r) * best[u + j] - z * best[v + j]) * w
      }
      add()
      if (block !== info && ((k & 511) === 511 || k + 1 === data.n)) mergeBlock(info, block)
    }
  }
}

export function profiler(data: Design, iterative = true) {
  const {
    random,
    p,
    d,
    reml,
    time,
    groups: { count },
  } = data
  const kernel = iterative ? mixedWorkspace(data) : undefined
  let cache: ReturnType<typeof crossProducts> | undefined
  // Parameterize G = LL′ in residual variance units so variances can reach zero.
  return (x: number[], diagnostics = false, differentiate = false) => {
    const a = x[0],
      b = random ? x[1] : 0,
      c = random ? x[2] : 0
    const rho = time ? Math.tanh(x[x.length - 1]) : 0
    if (Math.abs(rho) >= 1 - 1e-8) return
    if (!cache || cache.rho !== rho)
      cache = kernel?.crossProducts(rho) ?? crossProducts(data, rho, cache?.local)
    const { local, stride, cross } = cache
    const g00 = a * a,
      g01 = a * b,
      g11 = b * b + c * c,
      det = g00 * c * c
    // AR(1) whitening or a large variance ratio can cost several bits in the subtraction.
    // Recompute the projection for diagnostics only when L is safely invertible.
    const project =
      diagnostics &&
      (!!time || (g00 + g11) * data.n > 64 * count) &&
      Math.abs(a) >= 1e-5 &&
      (!random || Math.abs(c) >= 1e-5)
    const fast = !diagnostics ? kernel?.profile(a, b, c, cache.logdet, differentiate) : undefined
    const info = fast?.info ?? (project ? zeros(p + 1) : cross.map((row) => row.slice()))
    let logdet = fast?.logdet ?? 0,
      logBlock = fast ? 0 : cache.logdet
    const block = !fast && !project && count > 4096 ? zeros(p + 1) : info
    const m = p + 1
    const conditional =
      fast?.conditional ?? (time && differentiate ? new Float64Array(3 * count) : undefined)
    const best =
      fast?.best ?? (diagnostics || conditional ? new Float64Array(2 * count * m) : undefined)
    if (!fast)
      for (let g = 0; g < count; g++) {
        const start = g * stride,
          u = start + 3,
          v = u + m
        const s = local[start],
          t = local[start + 1],
          w = local[start + 2]
        // Woodbury and the determinant lemma avoid inverting a possibly singular G.
        const h = 1 + g00 * s + 2 * g01 * t + g11 * w + det * Math.max(0, s * w - t * t)
        logBlock += Math.log(h)
        const d00 = (g00 + det * w) / h,
          d01 = (g01 - det * t) / h,
          d11 = (g11 + det * s) / h
        if (conditional) {
          conditional[3 * g] = d00
          conditional[3 * g + 1] = d01
          conditional[3 * g + 2] = d11
        }
        for (let j = 0; j < m; j++) {
          const r = local[u + j],
            q = random ? local[v + j] : 0
          const e = d00 * r + d01 * q,
            f = d01 * r + d11 * q
          if (best) {
            best[2 * g * m + j] = e
            best[(2 * g + 1) * m + j] = f
          }
          if (!project)
            for (let k = 0; k <= j; k++)
              block[j][k] -= e * local[u + k] + (random ? f * local[v + k] : 0)
        }
        if (count > 4096 && ((g & 255) === 255 || g + 1 === count)) {
          if (block !== info) mergeBlock(info, block)
          logdet += logBlock
          logBlock = 0
        }
      }
    logdet += logBlock
    if (project && best) projectedGram(info, data, best, rho, a, b, c)
    const normal = positive(symmetric(p, (i, j) => info[i][j]))
    if (!normal) return
    const beta = normal.inverse.map((row) => dot(row, info[p]))
    const sigma2 = (info[p][p] - dot(beta, info[p])) / d
    if (!(sigma2 > 0)) return
    const value = Math.log(sigma2) + (logdet + (reml ? normal.logdet : 0)) / d
    if (!Number.isFinite(value)) return
    const fit = { value, beta, inverse: normal.inverse, sigma2, g00, g01, g11, rho, best }
    const score = differentiate ? covarianceScore(data, cache, x, fit) : undefined
    if (score && conditional && best) score.push(arScore(data, fit, best, conditional))
    return { ...fit, score }
  }
}

export type Profile = ReturnType<typeof profiler>
export type Fit = NonNullable<ReturnType<Profile>>

export function residuals(data: Design, { best, beta, sigma2, rho }: Fit) {
  if (!best) throw new Error(tx('缺少条件残差', 'Conditional residuals are missing'))
  const {
    groups: { order, begin, count },
    p,
    time,
    random,
    columns,
  } = data
  const m = p + 1
  let maximum = 0,
    extreme = 0
  for (let g = 0; g < count; g++) {
    const u = 2 * g * m,
      v = u + m
    let intercept = best[u + p],
      slope = best[v + p],
      last = 0
    for (let j = 0; j < p; j++) {
      intercept -= best[u + j] * beta[j]
      slope -= best[v + j] * beta[j]
    }
    for (let k = begin[g]; k < begin[g + 1]; k++) {
      const i = order[k]
      let error = columns[p][i] - intercept - (random ? random.x[i] * slope : 0)
      for (let j = 0; j < p; j++) error -= columns[j][i] * beta[j]
      const r = time && k > begin[g] ? rho ** (time[i] - time[order[k - 1]]) : 0
      const absolute = Math.abs(error - r * last) / Math.sqrt(sigma2 * (1 - r * r))
      last = error
      if (absolute > 3) extreme++
      maximum = Math.max(maximum, absolute)
    }
  }
  return { maximum, extreme }
}
