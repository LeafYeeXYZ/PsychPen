import { tx } from '../../locale.ts'
import { columns, groupCodes, type Group } from '../../validation.ts'
import { mean, sum } from '../base.ts'
import { checkSumOfSquares } from '../center.ts'
import { LeveneTest } from '../nonparam/levene.ts'

/**
 * An ANOVA factor and its ordered levels.
 *
 * 方差分析中的因素及其水平顺序。
 */
export interface Factor {
  /**
   * Nonempty name unique across all factors in the design.
   *
   * 因素名不能为空，且不能与设计中的其他因素重名。
   */
  name: string
  /**
   * At least two distinct labels in the order used for the measurement columns.
   *
   * 至少两个不同的水平标签，按测量列的顺序排列。
   */
  levels: Group[]
}
export type Fixed = Map<string, Group>

export function grid(factors: Factor[]) {
  let rows: Group[][] = [[]]
  for (const { levels } of factors)
    rows = rows.flatMap((row) => levels.map((level) => [...row, level]))
  return rows
}

export function terms(factors: Factor[]) {
  let result: string[][] = [[]]
  for (const { name } of factors) result = [...result, ...result.map((row) => [...row, name])]
  return result
}

export function design(samples: number[][], within: Factor[], between: Record<string, Group[]>) {
  const n = columns(samples, 1, 2)
  const ids = Array.from({ length: n }, () => 0)
  const groups = Object.entries(between).map(([name, labels]) => {
    const { codes, levels } = groupCodes(labels, n)
    for (let i = 0; i < n; i++) ids[i] = ids[i] * levels.length + codes[i]
    return { name, levels }
  })
  const factors = [...groups, ...within]
  if (
    !factors.length ||
    new Set(factors.map((f) => f.name.trim())).size !== factors.length ||
    factors.some((f) => !f.name.trim())
  )
    throw new RangeError(tx('请使用非空且不同的因素名称', 'Use distinct, nonempty factor names'))
  for (const { levels } of within) groupCodes(levels, levels.length, levels)
  const count = (axes: Factor[]) => axes.reduce((v, f) => v * f.levels.length, 1)
  const b = count(groups),
    w = count(within)
  if (w !== samples.length)
    throw new RangeError(
      tx('需要 {0} 列测量，每个条件组合一列', 'Supply {0} measurements, one per combination', w),
    )
  if (b > n || new Set(ids).size !== b)
    throw new RangeError(
      tx(
        '存在空单元格，请检查组间因素的全部组合',
        'An empty cell prevents estimation. Check all between-subjects combinations.',
      ),
    )
  if (n <= b)
    throw new RangeError(tx('残差自由度须大于零', 'Residual degrees of freedom must be positive'))
  // Dense contrast bases and their covariance matrices have quadratic storage cost.
  if (b * w > 10000 || b * b + w * w > 1_000_000)
    throw new RangeError(
      tx(
        '因素水平组合过多，请减少水平或因素',
        'Too many cells. Reduce the number of levels or factors.',
      ),
    )
  const indices = Array.from({ length: b }, () => Array<number>())
  ids.forEach((id, i) => indices[id].push(i))
  const counts = indices.map((row) => row.length)
  const origin = samples[0][0]
  const residual = samples.map(() => new Float64Array(n))
  const means = indices.map((rows) =>
    samples.map((col, j) => {
      const start = col[rows[0]]
      const center = mean(rows.map((i) => col[i] - start))
      for (const i of rows) residual[j][i] = col[i] - start - center
      return start - origin + center
    }),
  )
  const total = sum(samples.map((col) => sum(col.map((v) => (v - origin) ** 2))))
  checkSumOfSquares(total, samples)
  const conditions = grid(within)
  const cells = grid(groups).flatMap((row, i) =>
    conditions.map((condition, j) => ({
      levels: [...row, ...condition],
      n: counts[i],
      mean: origin + means[i][j],
      sd: Math.sqrt(sum(indices[i].map((k) => residual[j][k] ** 2)) / (counts[i] - 1)),
    })),
  )
  const levene =
    b === 1
      ? []
      : samples.map((col, i) => {
          try {
            const { w: f, p } = new LeveneTest(col, ids)
            return { levels: conditions[i], df1: b - 1, df2: n - b, f, p }
          } catch {
            return { levels: conditions[i], df1: b - 1, df2: n - b, f: NaN, p: NaN }
          }
        })
  return {
    groups,
    within,
    factors,
    means,
    residual,
    counts,
    origin,
    n,
    df: n - b,
    cells,
    levene,
    total,
  }
}
export type Design = ReturnType<typeof design>
