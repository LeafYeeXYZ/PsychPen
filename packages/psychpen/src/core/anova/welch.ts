import { tx } from '../../locale.ts'
import { sum } from '../base.ts'
import { centerGroups, checkSumOfSquares } from '../center.ts'
import { f2p, p2t, t2p } from '../distribution/index.ts'
import { studentizedRange } from '../distribution/range.ts'

/**
 * Compare independent group means without assuming equal variances.
 *
 * 用 Welch 方差分析比较独立组的均值，允许各组方差不同。
 *
 * @param samples - One array per group. Supply at least two groups, each with at least two distinct values.
 *
 * 每组传入一个数组。至少两组，每组至少含两个不同的值。
 *
 * @returns Welch’s F test and `compare(i, j)` for Games–Howell comparisons by zero-based group index.
 *
 * Welch F 检验结果及 Games–Howell 两两比较函数 `compare(i, j)`，组索引从 0 开始。
 */
export function welchAnova(samples: number[][]) {
  const k = samples.length
  if (k < 2) throw new Error(tx('至少需要两个有效组别', 'At least two valid groups are required'))
  const { means, local, shifted } = centerGroups(samples)
  const groups = samples.map((sample, i) => {
    const n = sample.length
    let squares = 0
    for (const x of sample) squares += (x - sample[0] - local[i]) ** 2
    if (n > 1) checkSumOfSquares(squares, [sample])
    const variance = squares / (n - 1)
    if (!(variance > 0) || !Number.isFinite(variance))
      throw new Error(
        tx(
          '各组至少需要两条记录且组内有变异',
          'Each group needs at least two observations with different values',
        ),
      )
    return { n, mean: means[i], sd: Math.sqrt(variance), v: variance / n }
  })
  const weights = groups.map(({ v }) => 1 / v)
  const total = sum(weights)
  const center = sum(shifted.map((m, i) => weights[i] * m)) / total
  const correction =
    sum(weights.map((w, i) => (1 - w / total) ** 2 / (groups[i].n - 1))) / (k ** 2 - 1)
  const df1 = k - 1
  const df2 = 1 / (3 * correction)
  const f =
    sum(shifted.map((m, i) => weights[i] * (m - center) ** 2)) /
    (df1 * (1 + 2 * (k - 2) * correction))
  const p = f2p(f, df1, df2)
  if (!Number.isFinite(p))
    throw new Error(
      tx('无法估计 Welch 统计量，请检查组内方差', 'Check within-group variances for Welch’s test'),
    )

  // Pair-specific degrees of freedom share a critical value only for a fixed group count.
  const critical = new Map<number, number>()
  /**
   * Compare groups by zero-based index. The difference and its 95% interval use mean `i` minus mean `j`.
   *
   * 按从 0 开始的组索引做两两比较。均值差及其 95% 置信区间均按第 `i` 组减第 `j` 组计算。
   *
   * @param i - Zero-based group index for the first mean.
   *
   * 第一组的索引，从 0 开始。
   *
   * @param j - Index of the group whose mean is subtracted.
   *
   * 均值作为减数的组别索引。
   */
  function compare(i: number, j: number) {
    const a = groups[i],
      b = groups[j]
    const diff = shifted[i] - shifted[j]
    const v = a.v + b.v
    const df = 1 / ((a.v / v) ** 2 / (a.n - 1) + (b.v / v) ** 2 / (b.n - 1))
    const se = Math.sqrt(v / 2)
    const q = Math.abs(diff) / se
    // For two groups the equivalent Welch t test also covers df below 2.
    if (k === 2) {
      const width = p2t(0.05, df) * Math.sqrt(v)
      return { diff, df, q, p: t2p(q / Math.SQRT2, df), low: diff - width, high: diff + width }
    }
    if (df < 2) return { diff, df, q, p: NaN, low: NaN, high: NaN }
    const range = studentizedRange(k, df)
    const cutoff = critical.get(df) ?? range.critical95()
    critical.set(df, cutoff)
    const width = cutoff * se
    return { diff, df, q, p: range.p(q), low: diff - width, high: diff + width }
  }
  return { groups, f, df1, df2, p, compare }
}
