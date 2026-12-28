import { tx } from '../locale.ts'
import { p2z, z2p } from './distribution/z.ts'
import { matrix, symmetric } from './matrix.ts'
import { bounded } from './optimize.ts'

export const density = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI)
export const normalQuantile = p2z

export function ordinalColumn(values: ArrayLike<number>) {
  const levels = [...new Set(Array.from(values))].toSorted((a, b) => a - b)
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

// Plackett 恒等式。令 ρ = sin θ 后被积函数在两端有界，以 Gauss–Legendre 求积。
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

/** 有限阈值网格加最后的边际。对累计概率和导数同做相邻差分。 */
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

export function polychoric(
  x: OrdinalColumn,
  y: OrdinalColumn,
  correction: 'none' | 'local' | 'binary' = 'none',
  observed?: number[][],
) {
  const n = x.codes.length
  // 相关估计可能校正空格。计算影响函数时仍需原始频数。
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
    // 保持两个边际不变的 2 × 2 连续性校正。
    const offset = counts[0][0] === 0 || counts[1][1] === 0 ? 0.5 : -0.5
    counts[0][0] += offset
    counts[1][1] += offset
    counts[0][1] -= offset
    counts[1][0] -= offset
  }
  if (correction !== 'binary') {
    // 对齐 psych::polychoric 所用 optimize() 的停止阈值，保留原版结果精度。
    return bounded(
      (rho) => {
        const { table } = cells(a, b, rho)
        let loss = 0
        for (let i = 0; i < counts.length; i++)
          for (let j = 0; j < counts[i].length; j++)
            if (counts[i][j]) loss -= counts[i][j] * Math.log(Math.max(table[i][j], 1e-100))
        return loss
      },
      -1,
      1,
      Number.EPSILON ** 0.25,
    )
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
  // 用相邻两次得分做割线插值。越界或进展过小时改用二分，保留根的区间。
  let low = -0.999999,
    high = 0.999999,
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

export function polyMatrix(columns: ArrayLike<number>[]) {
  const items = columns.map(ordinalColumn)
  const local = items.some((x) => x.counts.length !== items[0].counts.length)
  return symmetric(items.length, (i, j) =>
    i === j ? 1 : polychoric(items[i], items[j], local ? 'local' : 'none'),
  )
}
