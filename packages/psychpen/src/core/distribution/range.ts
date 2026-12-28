import { tx } from '../../locale.ts'
import { gammaln } from './utils.ts'
import { z2p } from './z.ts'

// 学生化极差的分段、截断和临界值初值与 R 的 ptukey、qtukey 对齐。
// 参考 jstat-esm 2.0.2 的分布实现，许可见 public/licenses/jstat.txt。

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
      x -= current / slope
      if (Math.abs(current / slope) < 1e-15) break
    }
    nodes[i - 1] = -x
    nodes[n - i] = x
    weights[i - 1] = weights[n - i] = 2 / ((1 - x * x) * slope * slope)
  }
  return { nodes, weights }
}
const inner = quadrature(12),
  outer = quadrature(16)

// 内层积分仅访问 ±8 范围的正态概率。在最近的 1/64 格点作五阶展开。
const areas = new Float64Array(513),
  densities = new Float64Array(513)
function normal(x: number) {
  const i = Math.round(Math.abs(x) * 64)
  const a = i / 64,
    h = Math.abs(x) - a,
    b = a * a
  if (!densities[i]) {
    areas[i] = z2p(a)
    densities[i] = Math.exp(-b / 2) / Math.sqrt(2 * Math.PI)
  }
  const high = (a * (3 - b)) / 24 + (h * (b * b - 6 * b + 3)) / 120
  const value = areas[i] + h * densities[i] * (1 + h * (-a / 2 + h * ((b - 1) / 6 + h * high)))
  return x < 0 ? 1 - value : value
}

// 固定尺度下，先计入落在对称区间的样本，再对两侧最远的观测积分。
function range(q: number, k: number) {
  if (q >= 16) return 1
  const half = q / 2
  const count = q > 3 ? 2 : 3
  const step = (8 - half) / (2 * count)
  const threshold = Math.exp(-30 / (k - 1))
  let area = 0
  for (let s = 0; s < count; s++) {
    const mid = half + (2 * s + 1) * step
    for (let j = 0; j < 12; j++) {
      const x = mid + step * inner.nodes[j]
      if (x * x > 60) break
      const mass = normal(x) - normal(x - q)
      if (mass < threshold) continue
      area += inner.weights[j] * Math.exp((-x * x) / 2) * mass ** (k - 1)
    }
  }
  const cdf = (2 * normal(half) - 1) ** k + (2 * k * step * area) / Math.sqrt(2 * Math.PI)
  return cdf <= Math.exp(-30) ? 0 : Math.min(1, cdf)
}

/** 外层按两倍的卡方均方积分，p 值和临界值共用同一批尺度与权重。 */
export function studentizedRange(k: number, df: number) {
  const scales: number[] = [],
    weights: number[] = [],
    ends: number[] = []
  if (df > 25000) {
    scales.push(1)
    weights.push(1)
    ends.push(1)
  } else if (df >= 2) {
    const step = df <= 100 ? 1 : df <= 800 ? 0.5 : df <= 5000 ? 0.25 : 0.125
    const base = Math.log(step) + (df / 2) * Math.log(df / 4) - gammaln(df / 2)
    for (let i = 0; i < 50; i++) {
      const mid = (2 * i + 1) * step
      let used = false
      for (let j = 0; j < 16; j++) {
        const t = mid + step * outer.nodes[j]
        const log = base + (df / 2 - 1) * Math.log(t) - (df * t) / 4
        if (log < -30) continue
        scales.push(Math.sqrt(t / 2))
        weights.push(outer.weights[j] * Math.exp(log))
        used = true
      }
      if (mid + step >= 2) ends.push(scales.length)
      if (!used && mid > 2) break
    }
  }
  function p(q: number) {
    if (!scales.length || k < 2) return NaN
    if (q <= 0) return 1
    if (q === Infinity) return 0
    let cdf = 0
    let i = 0
    for (const end of ends) {
      let part = 0
      for (; i < end; i++) part += weights[i] * range(q * scales[i], k)
      if (part <= 1e-14) break
      cdf += part
    }
    return Math.max(0, 1 - cdf)
  }
  function critical95() {
    if (!scales.length || k < 2) return NaN
    // 将 0.95 代入 qtukey 的初值近似，再用割线法反查临界值。
    const inv = df < 120 ? 1 / df : 0
    const t = 1.5753417423287785 + 1.3712174682210285 * inv
    const c = 0.8832 - 0.2368 * t + (1.208 * t - 1.214) * inv
    let x = t * (Math.SQRT2 + c * Math.log(k - 1))
    let fx = p(x) - 0.05
    let y = x + Math.sign(fx)
    for (let i = 0; i < 24; i++) {
      const fy = p(y) - 0.05
      if (Math.abs(y - x) < 1e-4 || fy === 0) return y
      const next = y - (fy * (y - x)) / (fy - fx)
      if (!(next > 0 && Number.isFinite(next))) break
      x = y
      fx = fy
      y = next
    }
    throw new Error(
      tx('学生化极差分布未收敛', 'The studentized range calculation did not converge'),
    )
  }
  return { p, critical95 }
}
