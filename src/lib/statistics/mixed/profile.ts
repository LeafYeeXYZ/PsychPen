import { tx } from '../../locale.ts'
import { dot, positive, symmetric, zeros } from '../matrix.ts'
import type { Design } from './design.ts'

/** 以相邻测量的条件分布白化。R 为独立或按时间间距的 AR(1) 残差相关阵。 */
function crossProducts(data: Design, rho: number) {
  const {
    columns,
    groups: { order, begin, count },
    time,
    random,
  } = data
  const m = columns.length
  const cross = zeros(m),
    row = new Float64Array(m)
  // 每组只存 Z'R⁻¹Z 的独立元素和 Z'R⁻¹[X,y]。
  const stride = 3 + (random ? 2 * m : m)
  const local = new Float64Array(stride * count)
  let logdet = 0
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
      logdet += Math.log(v)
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
        for (let h = 0; h <= j; h++) cross[j][h] += value * row[h]
      }
    }
  }
  return { local, stride, cross, logdet, rho }
}

export function profiler(data: Design) {
  const {
    random,
    p,
    d,
    reml,
    time,
    groups: { count },
  } = data
  let cache: ReturnType<typeof crossProducts> | undefined
  // G = LL' 以残差方差为单位。直接估计三角元素，允许方差估计落在零边界。
  return (x: number[], diagnostics = false) => {
    const a = x[0],
      b = random ? x[1] : 0,
      c = random ? x[2] : 0
    const rho = time ? Math.tanh(x[x.length - 1]) : 0
    if (Math.abs(rho) >= 1 - 1e-8) return
    if (!cache || cache.rho !== rho) cache = crossProducts(data, rho)
    const { local, stride, cross } = cache
    const g00 = a * a,
      g01 = a * b,
      g11 = b * b + c * c,
      det = g00 * c * c
    const info = cross.map((row) => row.slice())
    let logdet = cache.logdet
    const m = p + 1
    const best = diagnostics ? new Float64Array(2 * count * m) : undefined
    for (let g = 0; g < count; g++) {
      const start = g * stride,
        u = start + 3,
        v = u + m
      const s = local[start],
        t = local[start + 1],
        w = local[start + 2]
      // Woodbury 公式与矩阵行列式引理。即使 G 奇异也无需对它求逆。
      const h = 1 + g00 * s + 2 * g01 * t + g11 * w + det * Math.max(0, s * w - t * t)
      logdet += Math.log(h)
      const d00 = (g00 + det * w) / h,
        d01 = (g01 - det * t) / h,
        d11 = (g11 + det * s) / h
      for (let j = 0; j < m; j++) {
        const r = local[u + j],
          q = random ? local[v + j] : 0
        const e = d00 * r + d01 * q,
          f = d01 * r + d11 * q
        if (best) {
          best[2 * g * m + j] = e
          best[(2 * g + 1) * m + j] = f
        }
        for (let k = 0; k <= j; k++)
          info[j][k] -= e * local[u + k] + (random ? f * local[v + k] : 0)
      }
    }
    const normal = positive(symmetric(p, (i, j) => info[i][j]))
    if (!normal) return
    const beta = normal.inverse.map((row) => dot(row, info[p]))
    const sigma2 = (info[p][p] - dot(beta, info[p])) / d
    if (!(sigma2 > 0)) return
    const value = Math.log(sigma2) + (logdet + (reml ? normal.logdet : 0)) / d
    if (!Number.isFinite(value)) return
    return { value, beta, inverse: normal.inverse, sigma2, g00, g01, g11, rho, best }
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
