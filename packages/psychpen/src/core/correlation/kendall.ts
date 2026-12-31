import { tx } from '../../locale.ts'
import { vector } from '../../validation.ts'
import { z2p } from '../distribution/z.ts'

// Inserting the largest rank into permutations of size n − 1 adds 0 to n − 1 inversions.
// Build each half from the smaller tail so rounding never erases rare outcomes.
const counts = [new Float64Array([1])]
function exactP(n: number, score: number) {
  while (counts.length <= n) {
    const k = counts.length
    const previous = counts[k - 1]
    const last = (k * (k - 1)) / 2
    const next = new Float64Array(last + 1)
    let sum = 0
    for (let j = 0; j <= last / 2; j++) {
      sum += previous[j] ?? 0
      if (j >= k) sum -= previous[j - k]
      next[j] = next[last - j] = sum
    }
    counts.push(next)
  }
  const ways = counts[n]
  const end = (ways.length - 1 - Math.abs(score)) / 2
  let tail = 0,
    total = 1
  for (let i = 0; i <= end; i++) tail += ways[i]
  for (let i = 2; i <= n; i++) total *= i
  return Math.min(1, (2 * tail) / total)
}

/**
 * Cache ordered indices, dense ranks and tie corrections for repeated Kendall tests.
 *
 * 缓存排序索引、密集秩和并列校正量，供多次 Kendall 检验使用。
 *
 * @param values - At least two finite observations with at least two distinct values.
 *
 * 至少两个有限观测值，且取值不能全部相同。
 */
export function kendallSample(values: number[]) {
  vector(values, 2)
  const n = values.length
  const order = Uint32Array.from(values, (_, i) => i)
  order.sort((i, j) => values[i] - values[j])
  const rank = new Uint32Array(n)
  let levels = 0,
    pairs = 0,
    triples = 0
  for (let i = 0; i < n;) {
    let j = i + 1
    while (j < n && values[order[j]] === values[order[i]]) j++
    const size = j - i
    // Count ordered pairs and triples that are not entirely tied.
    pairs += size * (n - size)
    triples += size * (n - size) * (n + size - 3)
    levels++
    for (; i < j; i++) rank[order[i]] = levels
  }
  if (!pairs)
    throw new RangeError(
      tx(
        'Kendall 相关需要两列数值均有变异。',
        'Kendall correlation requires variation in both columns.',
      ),
    )
  return {
    /**
     * Zero-based row indices in ascending order of the observations.
     *
     * 按观测值升序排列的行索引，从 0 开始。
     */
    order,
    /**
     * Dense ranks starting at 1 in the original row order.
     *
     * 按原始行序排列的密集秩，从 1 开始。
     */
    rank,
    /**
     * Number of distinct values.
     *
     * 不同取值的个数。
     */
    levels,
    /**
     * Number of ordered pairs with unequal values.
     *
     * 取值不同的有序观测对数。
     */
    pairs,
    /**
     * Number of ordered triples whose values are not all equal.
     *
     * 取值不全相等的有序观测三元组数。
     */
    triples,
    /**
     * Whether any observations share a rank.
     *
     * 是否存在并列秩。
     */
    tied: levels < n,
  }
}

type Sample = ReturnType<typeof kendallSample>

/**
 * Compute Kendall’s τ-b from cached ranks and tie corrections.
 *
 * 用缓存的秩和并列校正量计算 Kendall 等级相关系数 τ-b。
 *
 * @param x - Output of `kendallSample` for the first variable.
 *
 * 对第一个变量调用 `kendallSample` 得到的结果。
 *
 * @param y - Output of `kendallSample` for the second variable, using the same observations in matching order.
 *
 * 对第二个变量调用 `kendallSample` 得到的结果。两列须使用相同的观测，行序一致。
 *
 * @returns The coefficient, two-sided p-value and whether the test was exact.
 *
 * 相关系数、双侧 p 值及是否采用精确检验。
 */
export function kendallRanks(x: Sample, y: Sample) {
  const n = x.order.length
  if (n !== y.order.length)
    throw new RangeError(tx('各列行数须相同', 'Columns must have the same length'))
  // Delay Fenwick tree updates until the entire block of ties in x has been queried.
  const tree = new Uint32Array(y.levels + 1)
  let score = 0
  for (let i = 0; i < n;) {
    let j = i
    while (j < n && x.rank[x.order[j]] === x.rank[x.order[i]]) {
      const r = y.rank[x.order[j++]]
      score -= i
      for (let t = r - 1; t > 0; t -= t & -t) score += tree[t]
      for (let t = r; t > 0; t -= t & -t) score += tree[t]
    }
    for (; i < j; i++) for (let t = y.rank[x.order[i]]; t < tree.length; t += t & -t) tree[t]++
  }
  const tau = (2 * score) / Math.sqrt(x.pairs * y.pairs)
  const exact = n < 50 && !x.tied && !y.tied
  // Factoring the tie-corrected variance avoids subtracting nearly equal cubic sums.
  const pairs = n * (n - 1)
  const variance =
    (x.pairs * y.pairs) / (2 * pairs) +
    (n > 2 ? (x.triples * y.triples) / (9 * pairs * (n - 2)) : 0)
  const p = exact ? exactP(n, score) : 2 * z2p(-Math.abs(score) / Math.sqrt(variance))
  return { tau, p, exact }
}

/**
 * Compute Kendall’s τ-b for paired observations.
 * The two-sided test is exact below 50 pairs without ties. Otherwise it uses a
 * tie-adjusted normal approximation without continuity correction.
 *
 * 用配对观测计算 Kendall 等级相关系数 τ-b。
 * 少于 50 对且没有并列值时做双侧精确检验，否则采用校正并列值的正态近似，不做连续性校正。
 *
 * @param x - First variable, with at least two finite observations.
 *
 * 第一个变量，至少有两个有限观测值。
 *
 * @param y - Second variable, paired with `x` by position. Both columns must vary.
 *
 * 第二个变量，与 `x` 逐项配对。两列均须有变异。
 */
export function kendall(x: number[], y: number[]) {
  return kendallRanks(kendallSample(x), kendallSample(y))
}

/**
 * Kendall coefficient and two-sided test.
 *
 * Kendall 相关系数与双侧检验。
 */
export type KendallResult = ReturnType<typeof kendall>
