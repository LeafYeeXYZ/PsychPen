import { tx } from '../../locale.ts'
import { choice } from '../../validation.ts'
import { c2p } from '../distribution/c.ts'
import { z2p } from '../distribution/z.ts'
import { alternatives, type Alternative } from '../ttest/inference.ts'
import { ranks } from './rank.ts'

// Match signif(a − b, 12) with ties rounded to even so paired ranks stay reproducible.
function difference(d: number) {
  const x = Math.abs(d)
  if (!Number.isFinite(x))
    throw new Error(tx('配对差值超出可计算范围', 'Paired differences exceed numeric limits'))
  if (x === 0 || (Number.isInteger(x) && x < 1e12)) return d
  const exponent = 11 - Math.floor(Math.log10(x))
  const scale = 10 ** Math.abs(exponent)
  if (!Number.isFinite(scale)) return Number(d.toPrecision(12))
  const scaled = exponent > 0 ? x * scale : x / scale
  let rounded = Math.round(scaled)
  if (rounded % 2 && rounded - scaled === 0.5) rounded--
  return Math.sign(d) * (exponent > 0 ? rounded / scale : rounded * scale)
}

// Condition on the observed midranks. Signed ranks allow all positive-sign subsets,
// whereas independent samples require subsets of exactly count ranks.
function distribution(weights: number[], count: number) {
  const n = weights.length
  const prefix = [0]
  for (const weight of weights) prefix.push(prefix[prefix.length - 1] + weight)
  if (!count) {
    const ways = new Float64Array(prefix[n] + 1)
    ways[0] = 1
    for (let i = 0; i < n; i++) {
      for (let t = prefix[i]; t >= 0; t--) ways[t + weights[i]] += ways[t]
    }
    return { ways, offset: 0 }
  }

  // Row j offsets sums by the minimum j-item sum. Descending updates prevent reuse of an item.
  const rows = Array.from(
    { length: count + 1 },
    (_, j) => new Float64Array(prefix[n] - prefix[n - j] - prefix[j] + 1),
  )
  rows[0][0] = 1
  for (let i = 0; i < n; i++) {
    const lower = Math.max(1, count - (n - i - 1))
    for (let j = Math.min(i + 1, count); j >= lower; j--) {
      const from = rows[j - 1],
        to = rows[j]
      const shift = weights[i] - weights[j - 1]
      const limit = prefix[i] - prefix[i - j + 1] - prefix[j - 1]
      for (let t = 0; t <= limit; t++) to[t + shift] += from[t]
    }
  }
  return { ways: rows[count], offset: prefix[count] }
}

function probability(lower: number, upper: number, alternative: Alternative) {
  if (alternative === 'less') return lower
  if (alternative === 'greater') return upper
  return Math.min(1, 2 * Math.min(lower, upper))
}

/**
 * Create a reusable rank test for two samples.
 *
 * 创建可重复调用的两样本秩检验函数。
 *
 * @param paired - Use `true` for Wilcoxon signed ranks on paired differences or `false` for Mann–Whitney U.
 *
 * 配对样本设为 `true`，对差值做 Wilcoxon 符号秩检验。独立样本设为 `false`，做 Mann–Whitney U 检验。
 * @param alternative - Test direction for the first sample relative to the second. Defaults to two-sided.
 *
 * 第一个样本相对于第二个样本的检验方向，默认双侧。
 * @returns A function accepting samples `a` and `b`. For independent samples only, pass the ranks of
 * `a.concat(b)` as the third argument to reuse them.
 *
 * 返回接受样本 `a` 和 `b` 的函数。仅在独立样本检验中，可将 `a.concat(b)` 的编秩结果作为第三个参数复用。
 */
export function rankComparison(paired: boolean, alternative: Alternative = 'two.sided') {
  choice(alternative, alternatives)
  let lastKey = ''
  let last: ReturnType<typeof distribution>
  function exactP(values: number[], score: number, size: number) {
    const scale = values.every(Number.isInteger) ? 1 : 2
    const weights = values.map((v) => v * scale).toSorted((a, b) => a - b)
    const n = values.length
    const reversed = size > n / 2
    const count = reversed ? n - size : size
    const key = count + ':' + weights.join(',')
    if (lastKey !== key) {
      last = distribution(weights, count)
      lastKey = key
    }
    const target = (reversed ? (n * (n + 1)) / 2 - score : score) * scale - last.offset
    let lower = 0,
      upper = 0,
      total = 0
    // Sum both tails directly to preserve tiny upper-tail probabilities.
    for (let i = 0; i < last.ways.length; i++) {
      const weight = last.ways[i]
      if (i <= target) lower += weight
      if (i >= target) upper += weight
      total += weight
    }
    return reversed
      ? probability(upper / total, lower / total, alternative)
      : probability(lower / total, upper / total, alternative)
  }

  return (
    /**
     * First sample. For paired data, differences use `a` minus `b`.
     *
     * 第一组样本。配对时按 `a` 减 `b` 计算差值。
     */
    a: number[],
    /**
     * Second sample, in matching order for paired data.
     *
     * 第二组样本。配对时与第一组逐行对应。
     */
    b: number[],
    /**
     * Optional ranks of `a.concat(b)` for independent samples only.
     *
     * 仅独立样本可传入 `a.concat(b)` 的预计算秩。
     */
    pooled?: ReturnType<typeof ranks>,
  ) => {
    const diffs: number[] = []
    if (paired) {
      for (let i = 0; i < a.length; i++) {
        const d = difference(a[i] - b[i])
        if (d !== 0) diffs.push(d)
      }
    }
    const { values, tied } = pooled ?? ranks(paired ? diffs.map(Math.abs) : a.concat(b))
    const n = values.length
    const zero = paired ? a.length - n : 0
    const exact = paired ? n < 50 : a.length < 50 && b.length < 50
    const denominator = paired ? (n * (n + 1)) / 2 : a.length * b.length
    let score = 0,
      squares = 0
    for (let i = 0; i < n; i++) {
      if (paired ? diffs[i] > 0 : i < a.length) score += values[i]
      squares += (paired ? values[i] : values[i] - (n + 1) / 2) ** 2
    }
    if (!denominator || !squares) return { statistic: NaN, p: NaN, effect: NaN, zero, tied, exact }
    const statistic = paired ? score : score - (a.length * (a.length + 1)) / 2
    const effect = (2 * statistic) / denominator - 1
    let p: number
    if (exact) p = exactP(values, score, paired ? 0 : a.length)
    else {
      // Squared midranks already account for ties in the null variance.
      const variance = paired ? squares / 4 : (denominator * squares) / (n * (n - 1))
      const delta = statistic - denominator / 2
      const correction =
        alternative === 'two.sided' ? Math.sign(delta) : alternative === 'less' ? -1 : 1
      const z = (delta - correction / 2) / Math.sqrt(variance)
      p = probability(z2p(z), z2p(-z), alternative)
    }
    return { statistic, p, effect, zero, tied, exact }
  }
}

// For few conditions, pairwise comparisons avoid a separate sort for each participant.
function withinRows(samples: number[][]) {
  const k = samples.length,
    n = samples[0].length
  const center = (k + 1) / 2
  const sums = samples.map(() => 0)
  const row = new Float64Array(k)
  let squares = 0
  for (let r = 0; r < n; r++) {
    if (k <= 8) {
      row.fill(center)
      for (let i = 0; i < k - 1; i++)
        for (let j = i + 1; j < k; j++) {
          const step = Math.sign(samples[i][r] - samples[j][r]) / 2
          row[i] += step
          row[j] -= step
        }
    } else row.set(ranks(samples.map((s) => s[r])).values)
    for (let i = 0; i < k; i++) {
      sums[i] += row[i]
      squares += (row[i] - center) ** 2
    }
  }
  const between = sums.reduce((s, v) => s + (v - n * center) ** 2, 0)
  return { meanRanks: sums.map((v) => v / n), statistic: ((k - 1) * between) / squares }
}

/**
 * Compute mean ranks and an omnibus rank test.
 * For two independent groups, `pooled` holds the ranks for reuse in a Mann–Whitney test.
 *
 * 计算平均秩并做总体秩检验。
 * 只有两个独立组时，`pooled` 返回可用于 Mann–Whitney U 检验的合并编秩结果。
 *
 * @param samples - One array per group or condition. For paired data, align all columns by participant.
 *
 * 每个组或条件传入一个数组。配对数据的各列须按被试逐行对齐。
 * @param paired - Use `true` for Friedman ranks within participants or `false` for pooled Kruskal–Wallis ranks.
 *
 * 设为 `true` 时用 Friedman 检验在各被试内编秩，设为 `false` 时用 Kruskal–Wallis 检验合并编秩。
 */
export function rankSummary(samples: number[][], paired: boolean) {
  const df = samples.length - 1
  if (paired) {
    const { meanRanks, statistic } = withinRows(samples)
    return {
      meanRanks,
      statistic,
      df,
      p: Number.isFinite(statistic) ? c2p(statistic, df) : NaN,
      pooled: undefined,
    }
  }
  const pooled = ranks(samples.flat())
  const n = pooled.values.length
  const center = (n + 1) / 2
  let offset = 0,
    between = 0,
    squares = 0
  const meanRanks = samples.map((sample) => {
    let total = 0
    for (let i = 0; i < sample.length; i++) {
      const score = pooled.values[offset++]
      total += score
      squares += (score - center) ** 2
    }
    between += (total - sample.length * center) ** 2 / sample.length
    return total / sample.length
  })
  const statistic = ((n - 1) * between) / squares
  return {
    meanRanks,
    statistic,
    df,
    p: Number.isFinite(statistic) ? c2p(statistic, df) : NaN,
    pooled: df === 1 ? pooled : undefined,
  }
}
