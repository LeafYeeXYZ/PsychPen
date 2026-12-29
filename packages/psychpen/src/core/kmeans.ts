import { tx } from '../locale.ts'
import { vector } from '../validation.ts'
import { integerCounts } from './frequency.ts'

/**
 * Partition the sample into k nonempty groups that minimize the within-group sum of squares.
 * 将样本分成 k 个非空组，使组内离差平方和最小。
 * @param values - Finite observations, possibly repeated. 有限观测值，允许重复。
 * @param k - Integer from 1 to the number of distinct values. 整数，最小为 1，最大为不同取值的个数。
 * @returns Labels in input order, numbered from 0 to k − 1 by increasing group mean. Ties stay together.
 * 按输入顺序返回组别标签，按组均值从小到大编号为 0 至 k − 1。相同值归入同一组。
 * @example
 * ```ts
 * kmeans1d([9, 0, 1, 9, 10], 2) // [1, 0, 0, 1, 1]
 * ```
 * @since 3.25.0
 */
export function kmeans1d(values: readonly number[], k: number): number[] {
  vector(values)
  const counts = integerCounts(values)
  const freq = new Map<number, number>()
  if (counts) {
    const { bins, low } = counts
    for (let i = 0; i < bins.length; i++) if (bins[i]) freq.set(low + i, bins[i])
  } else {
    for (const x of values) freq.set(x, (freq.get(x) ?? 0) + 1)
  }
  const n = freq.size
  if (!Number.isInteger(k) || k < 1 || k > n)
    throw new RangeError(
      tx(
        '分组数须为 1 到不同取值数之间的整数',
        'Choose an integer from 1 to the number of distinct values',
      ),
    )
  if (k === 1) return values.map(() => 0)
  const sorted = [...freq.keys()].toSorted((a, b) => a - b)
  // In one dimension each cluster occupies a contiguous interval. Compress ties
  // and keep their multiplicities in the prefix moments for [left, right).
  const count = new Float64Array(n + 1)
  const sum = new Float64Array(n + 1)
  const squares = new Float64Array(n + 1)
  const largest = Math.max(-sorted[0], sorted[n - 1])
  const scale = largest > 1e100 || largest < 1e-100 ? largest : 1
  const middle = n >> 1
  const origin = sorted[middle] / scale
  // Accumulate outwards so that subtracting prefixes for a small central
  // interval cannot cancel against a distant outlier.
  for (const direction of [-1, 1]) {
    for (let i = middle; i + direction >= 0 && i + direction <= n; i += direction) {
      const j = i + direction
      const value = sorted[Math.min(i, j)]
      const w = direction * (freq.get(value) ?? 0)
      const x = value / scale - origin
      count[j] = count[i] + w
      sum[j] = sum[i] + w * x
      squares[j] = squares[i] + w * x * x
    }
  }
  function cost(left: number, right: number) {
    if (right - left === 1) return 0
    const s = sum[right] - sum[left]
    const error = squares[right] - squares[left] - (s * s) / (count[right] - count[left])
    if (error > 1e-10 * (Math.abs(squares[right]) + Math.abs(squares[left]))) return error
    // Very tight groups far from the median need their own local origin.
    const base = sorted[left] / scale
    let total = 0
    let squared = 0
    for (let i = left + 1; i < right; i++) {
      const delta = sorted[i] / scale - base
      const weight = count[i + 1] - count[i]
      total += weight * delta
      squared += weight * delta * delta
    }
    return Math.max(0, squared - (total * total) / (count[right] - count[left]))
  }

  // Track only the middle cut along each optimal path. Reconstruct both sides
  // recursively, reusing the same O(n) scratch space even for large k.
  let prev = new Float64Array(n + 1)
  let next = new Float64Array(n + 1)
  let cuts = new Int32Array(n + 1)
  let nextCuts = new Int32Array(n + 1)
  function partition(lo: number, hi: number, groups: number, label: number) {
    if (groups === 1 || hi - lo === groups) {
      for (let i = lo; i < hi; i++) freq.set(sorted[i], groups === 1 ? label : label + i - lo)
      return
    }
    const half = groups >> 1
    const slack = hi - lo - groups
    for (let i = lo + 1; i <= lo + 1 + slack; i++) prev[i] = cost(lo, i)
    // Optimal last cuts are nondecreasing with the right endpoint. Restrict
    // the next search on each side to its feasible interval of cuts.
    function fill(first: number, last: number, low: number, high: number, row: number) {
      if (first > last) return
      const end = (first + last) >>> 1
      let best = Infinity
      let cut = low
      for (let j = low; j <= high && j < end; j++) {
        const sse = prev[j] + cost(j, end)
        if (sse <= best) {
          best = sse
          cut = j
        }
      }
      next[end] = best
      if (row > half) nextCuts[end] = row === half + 1 ? cut : cuts[cut]
      fill(first, end - 1, low, cut, row)
      fill(end + 1, last, cut, high, row)
    }
    for (let row = 2; row <= groups; row++) {
      const start = lo + row
      fill(row === groups ? hi : start, start + slack, start - 1, start + slack - 1, row)
      ;[prev, next] = [next, prev]
      ;[cuts, nextCuts] = [nextCuts, cuts]
    }
    const mid = cuts[hi]
    partition(lo, mid, half, label)
    partition(mid, hi, groups - half, label + half)
  }
  partition(0, n, k, 0)
  if (counts) {
    const { bins, low } = counts
    for (const [score, label] of freq) bins[score - low] = label
    const labels = Array<number>(values.length)
    for (let i = 0; i < values.length; i++) labels[i] = bins[values[i] - low]
    return labels
  }
  return values.map((x) => freq.get(x) ?? 0)
}
