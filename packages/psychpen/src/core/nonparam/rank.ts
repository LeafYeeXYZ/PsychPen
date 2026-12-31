import { tx } from '../../locale.ts'
import { corr, sortedCopy } from '../base.ts'
import { t2p } from '../distribution/t.ts'
import { integerCounts } from '../frequency.ts'

/**
 * Return one-based midranks and the number of observations involved in ties.
 *
 * 返回各观测值的秩及并列观测值的总数。秩从 1 开始，并列时取平均秩。
 *
 * @param values - Observations in their original order. Lower values receive lower ranks.
 *
 * 按原顺序传入的观测值。数值越小，秩越小。
 */
export function ranks(values: number[]): {
  /**
   * One-based average ranks in observation order.
   *
   * 按观测顺序排列的平均秩，秩从 1 开始。
   */
  values: number[]
  /**
   * Number of observations that share a rank with another observation.
   *
   * 与其他观测并列的观测总数。
   */
  tied: number
} {
  const counts = integerCounts(values)
  if (counts) {
    const { bins, low } = counts
    let below = 0,
      tied = 0
    for (let i = 0; i < bins.length; i++) {
      const count = bins[i]
      if (count > 1) tied += count
      bins[i] = below + (count + 1) / 2
      below += count
    }
    const ranked = Array<number>(values.length)
    for (let i = 0; i < values.length; i++) ranked[i] = bins[values[i] - low]
    return { values: ranked, tied }
  }
  const ordered = sortedCopy(values)
  const positions = new Map<number, number>()
  let tied = 0
  for (let i = 0; i < ordered.length;) {
    let j = i + 1
    while (j < ordered.length && ordered[i] === ordered[j]) j++
    positions.set(ordered[i], (i + 1 + j) / 2)
    if (j - i > 1) tied += j - i
    i = j
  }
  return { values: values.map((v) => Number(positions.get(v))), tied }
}

// Without ties, the null distribution of the sum of squared rank differences depends only on n.
const distributions = new Map<number, number[]>()
function rankDistribution(n: number) {
  const cached = distributions.get(n)
  if (cached) return cached
  const counts = Array<number>(1 + (n ** 3 - n) / 3).fill(0)
  const used = Array<boolean>(n).fill(false)
  function visit(i: number, d: number) {
    if (i === n) {
      counts[d]++
      return
    }
    for (let j = 0; j < n; j++) {
      if (used[j]) continue
      used[j] = true
      visit(i + 1, d + (i - j) ** 2)
      used[j] = false
    }
  }
  visit(0, 0)
  const total = counts.reduce((sum, v) => sum + v, 0)
  const cumulative = counts.map((_, i) => counts.slice(0, i + 1).reduce((s, v) => s + v, 0) / total)
  distributions.set(n, cumulative)
  return cumulative
}

/**
 * Compute Spearman’s ρ and its two-sided p-value. The p-value is exact for up to nine pairs without ties.
 *
 * 计算 Spearman 相关系数 ρ 和双侧 p 值。不超过九对观测且无并列时，返回精确 p 值。
 *
 * @param a - Output of `ranks` for the first nonconstant column, with at least three observations.
 *
 * 第一列的 `ranks` 结果，至少有三个观测值且不能全相同。
 * @param b - Output of `ranks` for a second nonconstant column with the same observations in the same order.
 *
 * 第二列的 `ranks` 结果，该列不能为常数列，须与第一列按观测对象逐行对齐。
 */
export function spearman(a: ReturnType<typeof ranks>, b: ReturnType<typeof ranks>) {
  const n = a.values.length
  if (n < 3 || b.values.length !== n)
    throw new Error(
      tx(
        'Spearman 相关至少需要三对完整记录',
        'Spearman correlation requires at least three complete pairs',
      ),
    )
  const rho = Math.min(1, Math.max(-1, corr(a.values, b.values, [(n + 1) / 2, (n + 1) / 2])))
  if (!Number.isFinite(rho))
    throw new Error(
      tx('常数列无法计算 Spearman 相关', 'Spearman correlation requires nonconstant columns'),
    )
  const exact = n <= 9 && !a.tied && !b.tied
  if (exact) {
    const distance = a.values.reduce((s, v, i) => s + (v - b.values[i]) ** 2, 0)
    const distribution = rankDistribution(n)
    const tail = Math.min(distance, distribution.length - 1 - distance)
    return { rho, p: Math.min(1, 2 * distribution[tail]), exact }
  }
  return { rho, p: t2p(Math.abs(rho) * Math.sqrt((n - 2) / (1 - rho ** 2)), n - 2), exact }
}

/**
 * Two-sided Fisher exact test for a 2 × 2 table with fixed margins.
 *
 * 固定边际频数的 2 × 2 列联表双侧 Fisher 精确检验。
 */
export function fisherExact([[a, b], [c, d]]: number[][]) {
  const n = a + b + c + d,
    k = a + c,
    m = a + b
  const low = Math.max(0, m + k - n),
    high = Math.min(k, m)
  const mode = Math.min(high, Math.floor(((m + 1) * (k + 1)) / (n + 2)))
  const up = (i: number) => ((k - i) * (m - i)) / ((i + 1) * (n - k - m + i + 1))
  // Once a weight becomes subnormal, repeated multiplication can round back to the same value.
  const floor = Number.MIN_VALUE / Number.EPSILON
  let observed = 1
  for (let i = mode; i < a; i++) {
    observed *= up(i)
    if (observed < floor) return 0
  }
  for (let i = mode; i > a; i--) {
    observed /= up(i - 1)
    if (observed < floor) return 0
  }
  if (observed >= 1 - 1e-7) return 1
  let total = 1,
    extreme = 0
  for (const direction of [-1, 1]) {
    let weight = 1
    for (let i = mode; direction < 0 ? i > low : i < high; i += direction) {
      weight *= direction < 0 ? 1 / up(i - 1) : up(i)
      if (weight < floor) break
      total += weight
      if (weight <= observed * (1 + 1e-7)) extreme += weight
    }
  }
  return extreme / total
}
