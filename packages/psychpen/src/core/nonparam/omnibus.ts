import { tx } from '../../locale.ts'
import { choice, columns, vector } from '../../validation.ts'
import { median, sortedCopy, sum } from '../base.ts'
import { c2p } from '../distribution/c.ts'
import { alternatives, type Alternative } from '../ttest/inference.ts'

/**
 * Compare independent groups with Mood’s median test using Pearson’s χ² without continuity correction.
 *
 * 用 Mood 中位数检验比较独立组，采用未经连续性校正的 Pearson χ²。
 *
 * @param samples - One nonempty array per group, with at least two groups.
 *
 * 每组一个非空数组，至少两组。
 *
 * @param ties - Count ties at the pooled median as `'below'` (default) or `'above'`, or exclude them with
 * `'omit'`. No group or side may be empty.
 *
 * 等于合并中位数的观测可归入下方（默认 `'below'`）、归入上方（`'above'`）或剔除（`'omit'`）。处理后每组和中位数两侧均须有观测。
 *
 * @returns The pooled median, group counts and χ² test. The rows of `expected` give expected counts above,
 * then below the median.
 *
 * 合并中位数、各组频数和 χ² 检验结果。`expected` 的两行依次为中位数上方和下方的期望频数。
 */
export function medianTest(samples: number[][], ties: 'below' | 'above' | 'omit' = 'below') {
  choice(ties, ['below', 'above', 'omit'])
  if (samples.length < 2)
    throw new RangeError(tx('至少需要两个独立组', 'Use at least two independent groups.'))
  for (const sample of samples) vector(sample)
  const center = median(samples.flat())
  const above: number[] = [],
    below: number[] = [],
    equal: number[] = []
  for (const sample of samples) {
    let high = 0,
      low = 0
    for (const v of sample) {
      if (v > center) high++
      else if (v < center) low++
    }
    const tied = sample.length - high - low
    if (!high && !low && ties === 'omit')
      throw new RangeError(
        tx(
          '剔除等于合并中位数的观测后存在空组',
          'Omitting ties at the pooled median leaves an empty group.',
        ),
      )
    above.push(high + (ties === 'above' ? tied : 0))
    below.push(low + (ties === 'below' ? tied : 0))
    equal.push(tied)
  }
  const high = sum(above),
    low = sum(below)
  if (!high || !low)
    throw new RangeError(
      tx(
        '按合并中位数划分后，至少一侧没有观测值',
        'No observations remain on one side of the pooled median.',
      ),
    )
  const n = high + low
  const sizes = above.map((count, j) => count + below[j])
  const expected = [high, low].map((count) => sizes.map((size) => (count * size) / n))
  // Combining the two cells in each group avoids subtracting rounded expected counts.
  const statistic = sum(
    sizes.map((size, j) => (above[j] * low - below[j] * high) ** 2 / (size * high * low)),
  )
  const df = samples.length - 1
  const p = c2p(statistic, df)
  return { median: center, above, below, equal, n, expected, statistic, df, p }
}

/**
 * Compare paired binary proportions with Cochran’s Q.
 *
 * 用 Cochran Q 检验比较配对的二分类比例。
 *
 * @param samples - One 0/1 column per condition, with at least two conditions and two participants in
 * matching order. At least one participant’s response must vary across conditions.
 *
 * 每个条件一列 0/1 数据，至少两个条件、两名被试，各列按被试对齐。至少一名被试在不同条件下的反应须有变化。
 *
 * @returns Q, degrees of freedom, p-value, counts of ones by condition (`totals`) and participant count (`n`).
 *
 * Q 统计量、自由度、p 值、各条件下取值为 1 的人数（`totals`）和总人数（`n`）。
 */
export function cochranQ(samples: number[][]) {
  const n = columns(samples, 2, 2)
  const k = samples.length,
    df = k - 1
  const totals = samples.map(() => 0)
  let denominator = 0
  for (let i = 0; i < n; i++) {
    let count = 0
    for (let j = 0; j < k; j++) {
      const value = samples[j][i]
      if (value !== 0 && value !== 1)
        throw new RangeError(
          tx('请将每个条件的结果编码为 0 或 1', 'Code each condition as 0 or 1.'),
        )
      totals[j] += value
      count += value
    }
    denominator += count * (k - count)
  }
  if (!denominator)
    throw new RangeError(
      tx(
        '每名被试在各条件下的结果均相同，无法检验比例差异',
        'No participant changed outcomes across conditions.',
      ),
    )
  // Center the counts before squaring to avoid cancellation for nearly equal rates.
  const total = sum(totals)
  const statistic = (df * sum(totals.map((v) => (k * v - total) ** 2))) / (k * denominator)
  return { statistic, df, p: c2p(statistic, df), totals, n }
}

function distance(delta: number, alternative: Alternative) {
  return alternative === 'two.sided' ? Math.abs(delta) : alternative === 'greater' ? delta : -delta
}

// Conditional on i and j labels so far, the last label is from x with probability i/(i+j).
// Accumulate boundary hits directly so a tiny upper tail survives. Tied blocks are indivisible CDF jumps.
function exactKS(
  n: number,
  m: number,
  threshold: number,
  ends: Uint8Array,
  alternative: Alternative,
) {
  const hit = new Float64Array(m + 1)
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      if (ends[i + j] && distance(i * m - j * n, alternative) >= threshold) hit[j] = 1
      else if (i && j) hit[j] = (i * hit[j] + j * hit[j - 1]) / (i + j)
      else if (j) hit[j] = hit[j - 1]
    }
  }
  return hit[m]
}

function limitingKS(t: number, twoSided: boolean) {
  if (!twoSided) return Math.exp(-2 * t)
  // Switch between the theta series for the CDF at small t and the alternating upper tail.
  const small = t < 0.64
  let total = 0
  for (let j = 1; ; j++) {
    const term = small
      ? Math.exp(-((Math.PI * (2 * j - 1)) ** 2) / (8 * t))
      : Math.exp(-2 * j * j * t)
    total += small || j % 2 ? term : -term
    if (term <= Number.EPSILON * total) break
  }
  return small ? 1 - Math.sqrt((2 * Math.PI) / t) * total : 2 * total
}

/**
 * Compare two independent empirical distributions with the Kolmogorov–Smirnov test.
 *
 * 用 Kolmogorov–Smirnov 检验比较两个独立样本的经验分布。
 *
 * @param x - At least one finite observation from the first population.
 *
 * 第一个总体的样本，至少一个有限观测值。
 *
 * @param y - An independent sample of at least one finite observation from the second population.
 *
 * 第二个总体的独立样本，至少一个有限观测值。
 *
 * @param alternative - Use `'two.sided'` for the largest absolute gap between the empirical CDFs,
 * `'greater'` for max(Fx − Fy) or `'less'` for max(Fy − Fx).
 *
 * 默认 `'two.sided'` 取两个经验分布函数之差的最大绝对值。`'greater'` 取 max(Fx − Fy)，`'less'` 取 max(Fy − Fx)。
 *
 * @returns D (`statistic`), p-value and flags for pooled ties and exact inference. For a sample size
 * product below 10,000, `exact` is true and `p` is the permutation probability conditional on pooled ties.
 * Otherwise `p` uses the limiting distribution.
 *
 * D 统计量（`statistic`）、p 值及并列值和精确计算标记。
 * 两组样本量之积小于 10,000 时，`exact` 为真，`p` 是固定合并样本中并列值的精确置换概率。否则按渐近分布计算 `p`。
 */
export function twoSampleKS(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  vector(x)
  vector(y)
  choice(alternative, alternatives)
  const a = sortedCopy(x),
    b = sortedCopy(y)
  const n = a.length,
    m = b.length
  const ends = n * m < 10000 ? new Uint8Array(n + m + 1) : undefined
  let i = 0,
    j = 0,
    peak = 0,
    tied = false
  while (i < n || j < m) {
    const start = i + j
    const next = Math.min(a[i] ?? Infinity, b[j] ?? Infinity)
    while (a[i] === next) i++
    while (b[j] === next) j++
    if (i + j > start + 1) tied = true
    if (ends) ends[i + j] = 1
    peak = Math.max(peak, distance(i * m - j * n, alternative))
  }
  const statistic = peak / (n * m)
  const p =
    peak === 0
      ? 1
      : ends
        ? exactKS(n, m, peak, ends, alternative)
        : limitingKS((statistic ** 2 * n * m) / (n + m), alternative === 'two.sided')
  return { statistic, p, tied, exact: !!ends }
}

/**
 * Counts around the pooled median and Pearson’s test.
 *
 * 合并中位数两侧的频数与 Pearson 检验结果。
 */
export type MedianTestResult = ReturnType<typeof medianTest>

/**
 * Event counts by condition and Cochran’s Q.
 *
 * 各条件的事件数与 Cochran Q 检验结果。
 */
export type CochranQResult = ReturnType<typeof cochranQ>

/**
 * Empirical CDF distance and its tail probability.
 *
 * 经验分布函数的距离及其尾概率。
 */
export type TwoSampleKSResult = ReturnType<typeof twoSampleKS>
