import { tx } from '../../locale.ts'
import { p2t, t2p } from './t.ts'
import { z2p } from './z.ts'

// Gauss–Legendre 求积，牛顿法求正根，再利用对称性补全区间。
function quadrature(n: number) {
  const nodes = new Float64Array(n),
    weights = new Float64Array(n)
  for (let i = 1; i <= n / 2; i++) {
    let x = Math.cos((Math.PI * (i - 0.25)) / (n + 0.5))
    let slope = 0
    for (let iter = 0; iter < 10; iter++) {
      let prev = 0,
        current = 1
      for (let j = 1; j <= n; j++) {
        const next = ((2 * j - 1) * x * current - (j - 1) * prev) / j
        prev = current
        current = next
      }
      slope = (n * (prev - x * current)) / (1 - x * x)
      if (Math.abs(current / slope) < 1e-16) break
      x -= current / slope
    }
    nodes[i - 1] = -x
    nodes[n - i] = x
    weights[i - 1] = weights[n - i] = 2 / ((1 - x * x) * slope * slope)
  }
  return { nodes, weights }
}

// 三组时去掉共同均值后剩下二维各向同性正态。六个方向各占 60°，
// 用对称性只积半个扇区。径向与卡方尺度可直接积掉。
const sector = quadrature(12)
const angles = sector.nodes.map((x) => Math.tan(((x + 1) * Math.PI) / 12))
function three(q: number, df: number) {
  const { log, r } = tilt(q, df)
  if (log < -750) return 0
  // 极小右尾的质量集中在角度 0 附近，按有效极差细分。
  const parts = Math.max(1, Math.ceil(r / 6))
  let sum = 0
  for (let part = 0; part < parts; part++) {
    for (let i = 0; i < sector.nodes.length; i++) {
      const t =
        parts === 1
          ? angles[i]
          : Math.tan(((sector.nodes[i] + 1 + 2 * part) * Math.PI) / (12 * parts))
      const x = 0.5 * (r * t) ** 2
      sum += sector.weights[i] * Math.exp(df === Infinity ? -x / 2 : (-df / 2) * Math.log1p(x / df))
    }
  }
  return combine(log, sum / (2 * parts))
}

// 将极差的主要衰减项提到积分外。log = log(a^df)，r = q a。
function tilt(q: number, df: number) {
  if (df === Infinity) return { log: (-q * q) / 4, r: q }
  const x = (q * q) / 2 / df
  if (x === Infinity)
    return {
      log: df * ((Math.LN2 + Math.log(df)) / 2 - Math.log(q)),
      r: Math.SQRT2 * Math.sqrt(df),
    }
  return { log: (-df / 2) * Math.log1p(x), r: q / Math.sqrt(1 + x) }
}

// 避免先算极小的指数项时提前下溢。
function combine(log: number, h: number) {
  return log < -700 ? Math.exp(log + Math.log(h)) : Math.exp(log) * h
}

// 对最大值 x 条件化。给定其余 k−1 个值均小于 x，至少一个落在 x−r
// 以下的概率为 1−(1−Φ(x−r)/Φ(x))^(k−1)。直接算右尾，避免 1−CDF 相消。
// 正态极差的尾概率乘 exp(r²/4) 后缓慢变化，只依赖组数，可跨自由度复用。
const resolution = 32
const offset = 32 * resolution
const normal = new Float64Array(2 * offset + 1)
function cdf(i: number) {
  return (normal[offset + i] ||= z2p(i / resolution))
}
// 只缓存最近用到的少数组数，避免不同数据集使缓存无限增长。
const tables = new Map<number, { values: Float64Array; density: Float64Array }>()
function interpolationWeights(order: number) {
  const weights = new Float64Array(order)
  weights[0] = 1
  for (let i = 1; i < order; i++) weights[i] = (-weights[i - 1] * (order - i)) / i
  return weights
}
const standard = interpolationWeights(10)
const manyGroups = interpolationWeights(12)

function normalRange(k: number) {
  let table = tables.get(k)
  if (!table) {
    const oldest = tables.keys().next()
    if (tables.size >= 8 && !oldest.done) tables.delete(oldest.value)
    table = { values: new Float64Array(25 * resolution), density: new Float64Array(normal.length) }
    tables.set(k, table)
  }
  const { values, density } = table
  const barycentric = k <= 256 ? standard : manyGroups
  const order = barycentric.length
  const step = k <= 16 ? 4 : k <= 256 ? 3 : k <= 10000 ? 2 : 1
  // 近零时还要覆盖 k 个正态变量最大值的右尾。
  const end = (k <= 256 ? 9 : 12) * resolution
  function entry(i: number): number {
    // 原点附近的插值延拓：普通极差 CDF 的解析延拓满足 F(−r)=(−1)^(k−1)F(r)。
    if (i < 0) return k % 2 ? entry(-i) : 2 * Math.exp((i / resolution) ** 2 / 4) - entry(-i)
    if (!i) return 1
    if (values[i]) return values[i]
    const r = i / resolution
    let sum = 0
    // 两侧正态密度的乘积集中在 r/2 附近。
    const center = Math.round(i / 2)
    for (let j = center - 8 * resolution; j <= center + end; j += step) {
      const x = j / resolution
      const upper = cdf(j)
      const mass = (density[offset + j] ||= Math.exp((-x * x) / 2 + (k - 1) * Math.log1p(-cdf(-j))))
      const fraction = Math.min(1, cdf(j - i) / upper)
      sum -= mass * Math.expm1((k - 1) * Math.log1p(-fraction))
    }
    values[i] = (k * (step / resolution) * sum * Math.exp((r * r) / 4)) / Math.sqrt(2 * Math.PI)
    return values[i]
  }
  return (r: number) => {
    // 极远尾中两对同时越界的贡献可忽略，单对的正态尾用 Mills 连分式。
    if (r >= 24) {
      const x = r / Math.SQRT2
      let rest = 0
      for (let i = 9; i > 0; i--) rest = i / (x + rest)
      return (k * (k - 1)) / Math.sqrt(2 * Math.PI) / (x + rest)
    }
    if (r < 1e-9) return 1
    const u = r * resolution
    // 局部等距节点的重心插值，交替二项式系数就是插值权重。
    const start = Math.floor(u) - order / 2 + 1
    let sum = 0,
      weight = 0
    for (let i = 0; i < order; i++) {
      const j = start + i
      const y = values[j] || entry(j)
      if (u === j) return y
      const w = barycentric[i] / (u - j)
      sum += w * y
      weight += w
    }
    return sum / weight
  }
}

// Gauss–Hermite 正半轴节点与归一化权重，大自由度时按峰附近的高斯项求积。
const hermite = [
  [2.930637420257244, 0.00011261453837536777],
  [1.981656756695843, 0.009635220120788266],
  [1.1571937124467802, 0.11723990766175901],
  [0.3811869902073221, 0.37301225767907736],
]

// S(r) = exp(−r²/4) H(r)。将指数项并入卡方密度并重新定标后，
// P(Q>q) = a^df E[H(q a s)]，a = (1+q²/(2df))^(−1/2)，df s² ~ χ²(df)。
// 在 log(s) 上用等距梯形求积。密度以 0 为峰，归一化时消去 Gamma 常数。
function mixture(k: number, df: number) {
  const scaled = normalRange(k)
  const scales: number[] = [],
    weights: number[] = []
  let total = 0
  function add(u: number, factor: number) {
    // u 很小时保留二阶项，避免自由度很大时的相消。
    const exponent =
      Math.abs(u) < 1e-4
        ? -u * u * (1 + u * (2 / 3 + u * (1 / 3 + (2 * u) / 15)))
        : u - Math.expm1(2 * u) / 2
    const log = df * exponent
    if (log < -44) return false
    const weight = factor * Math.exp(log)
    total += weight
    weights.push(weight)
    scales.push(Math.exp(u))
    return true
  }
  if (df === Infinity) return (q: number) => combine((-q * q) / 4, scaled(q))
  if (df >= 20000 && k <= 256) {
    for (const [x, w] of hermite) {
      const u = x / Math.sqrt(df)
      const factor = w * Math.exp(x * x)
      add(u, factor)
      add(-u, factor)
    }
  } else {
    // u=t−(exp(−2t)−1)/8 压缩小自由度下很长的左尾，同时计入雅可比。
    const step = Math.min(0.105 / Math.log(k), 0.39 / Math.sqrt(df))
    for (const sign of [-1, 1]) {
      for (let i = sign < 0 ? 1 : 0; ; i++) {
        const t = i * sign * step
        const e = Math.expm1(-2 * t) / 8
        if (!add(t - e, 1.25 + 2 * e)) break
      }
    }
  }
  return (q: number) => {
    const { log, r } = tilt(q, df)
    if (log < -840) return 0
    let sum = 0
    for (let i = 0; i < scales.length; i++) sum += weights[i] * scaled(r * scales[i])
    return combine(log, sum / total)
  }
}

export function studentizedRange(k: number, df: number) {
  const valid = Number.isSafeInteger(k) && k >= 2 && df >= 2
  const tail = valid && k > 3 ? mixture(k, df) : undefined
  function p(q: number) {
    if (!valid || Number.isNaN(q)) return NaN
    if (q <= 0) return 1
    if (q === Infinity) return 0
    if (k === 2) return t2p(q / Math.SQRT2, df)
    return Math.min(1, tail ? tail(q) : three(q, df))
  }
  function critical95() {
    if (!valid) return NaN
    if (k === 2) return Math.SQRT2 * p2t(0.05, df)
    // 以 log P 作割线迭代，保留包围区间，越界时退回二分。
    let low = 0,
      high = Infinity
    let x = 0,
      fx = Math.log(20)
    let y = (2.5 + 1.6 * Math.log(k - 1) ** 0.6) * (1 + 2 / df)
    for (let i = 0; i < 64; i++) {
      const fy = Math.log(p(y) / 0.05)
      if (Math.abs(fy) < 2e-14) return y
      if (fy > 0) low = y
      else high = y
      if (high - low <= 2e-14 * y) return y
      const next = y - (fy * (y - x)) / (fy - fx)
      x = y
      fx = fy
      y = next > low && next < high ? next : high === Infinity ? 2 * y : (low + high) / 2
    }
    throw new Error(
      tx('学生化极差分布未收敛', 'The studentized range calculation did not converge'),
    )
  }
  return { p, critical95 }
}
