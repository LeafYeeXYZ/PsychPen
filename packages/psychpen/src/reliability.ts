export * from './core/reliability/index.ts'
export * from './core/reliability/icc.ts'

import { corr, mean, std, sum, vari } from './core/base.ts'
import { tx } from './locale.ts'
import { choice, columns, tableTotal } from './validation.ts'

/** Cohen's kappa for a square table. Both raters must share the same category order. */
export function kappa(counts: number[][], weight: 'none' | 'linear' | 'quadratic' = 'none') {
  choice(weight, ['none', 'linear', 'quadratic'])
  const n = tableTotal(counts)
  if (counts.length !== counts[0].length)
    throw new RangeError(tx('Kappa 需要方阵', 'Kappa requires a square table'))
  const k = counts.length
  const a = counts.map((row) => sum(row) / n),
    b = counts.map((_, j) => sum(counts.map((r) => r[j])) / n)
  const dis = counts.map((row, i) =>
    row.map((_, j) =>
      weight === 'none'
        ? Number(i !== j)
        : (Math.abs(i - j) / (k - 1)) ** (weight === 'linear' ? 1 : 2),
    ),
  )
  const obs = sum(counts.map((row, i) => sum(row.map((x, j) => (x / n) * dis[i][j]))))
  const expectedA = dis.map((row) => sum(row.map((d, j) => d * b[j])))
  const expectedB = dis.map((_, j) => sum(dis.map((row, i) => row[j] * a[i])))
  const exp = sum(expectedA.map((d, i) => d * a[i]))
  if (!(exp > 0))
    throw new Error(
      tx(
        '两列没有可比较的类别变化',
        'No comparable variation in categories across the two columns.',
      ),
    )
  const value = 1 - obs / exp
  // 多项分布的 delta 法，两个边际均由同一张表估计。
  const influence = counts.flatMap((row, i) =>
    row.map((x, j) => ({
      p: x / n,
      d: -dis[i][j] / exp + (obs * (expectedA[i] + expectedB[j])) / exp ** 2,
    })),
  )
  const avg = sum(influence.map(({ p, d }) => p * d))
  const se = Math.sqrt(sum(influence.map(({ p, d }) => p * (d - avg) ** 2)) / n)
  return {
    n,
    observed: 1 - obs,
    expected: 1 - exp,
    kappa: value,
    se,
    ci:
      se > 0
        ? ([Math.max(-1, value - 1.96 * se), Math.min(1, value + 1.96 * se)] as [number, number])
        : undefined,
  }
}

/** One numeric column per item. Reverse-scored items use zero-based indices. */
export function itemAnalysis(
  data: number[][],
  { lower, upper, reverse = [] }: { lower: number; upper: number; reverse?: number[] },
) {
  columns(data)
  if (data.length < 2)
    throw new Error(tx('每个分量表至少选两题', 'Select at least two items per subscale.'))
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || !(upper > lower))
    throw new Error(tx('请指定有效的计分上下限', 'Enter valid lower and upper score bounds.'))
  if (
    reverse.some((v) => !Number.isInteger(v) || v < 0 || v >= data.length) ||
    new Set(reverse).size !== reverse.length
  )
    throw new Error(
      tx('反向题必须在所选题目中', 'Choose reverse-keyed items from the selected items.'),
    )
  const items = data.map((col, i) => {
    if (col.some((v) => v < lower || v > upper))
      throw new Error(
        tx(
          '存在超出计分范围的值，请核对缺失编码及上下限',
          'Some values fall outside the scoring range. Check missing codes and score bounds.',
        ),
      )
    return reverse.includes(i) ? col.map((v) => lower + (upper - v)) : col
  })
  const n = items[0].length,
    k = items.length
  if (n < 3)
    throw new Error(tx('至少需要三条完整记录', 'At least three complete cases are required.'))
  const total = items[0].map((_, i) => sum(items.map((col) => col[i])))
  const vt = vari(total)
  if (!(vt > 0))
    throw new Error(
      tx('总分没有变异，请检查计分方向', 'Total scores are constant. Check scoring directions.'),
    )
  const vs = items.map((v) => vari(v)),
    sv = sum(vs)
  const alpha = (k / (k - 1)) * (1 - sv / vt)
  const order = total.map((_, i) => i).toSorted((a, b) => total[a] - total[b])
  const m = Math.max(1, Math.round(n * 0.27))
  // 在高低组边界按同分人数分配权重，避免输入顺序改变区分度。
  function tailWeights(sorted: number[]) {
    const cutoff = total[sorted[m - 1]]
    const tied = sorted.filter((i) => total[i] === cutoff).length
    const weight = (m - sorted.findIndex((i) => total[i] === cutoff)) / tied
    return sorted
      .map((index, j) => ({ index, w: total[index] === cutoff ? weight : j < m ? 1 : 0 }))
      .filter((v) => v.w > 0)
  }
  const low = tailWeights(order),
    high = tailWeights(order.toReversed())
  const details = items.map((col, i) => {
    const rest = total.map((v, j) => v - col[j])
    const vr = vari(rest)
    const deleted = k > 2 && vr > 0 ? ((k - 1) / (k - 2)) * (1 - (sv - vs[i]) / vr) : NaN
    const top = sum(high.map(({ index, w }) => col[index] * w)) / m
    const bottom = sum(low.map(({ index, w }) => col[index] * w)) / m
    return {
      reversed: reverse.includes(i),
      mean: mean(col),
      sd: std(col),
      difficulty: (mean(col) - lower) / (upper - lower),
      discrimination: (top - bottom) / (upper - lower),
      citc: vs[i] > 0 && vr > 0 ? corr(col, rest) : NaN,
      alphaIfDeleted: deleted,
    }
  })
  return {
    n,
    k,
    alpha,
    totalMean: mean(total),
    totalSD: std(total),
    itemMean: mean(total) / k,
    tailSize: m,
    details,
    scores: items,
  }
}

import { intraclass } from './core/reliability/icc.ts'
import { AlphaReliability, CorrReliability, HalfReliability } from './core/reliability/index.ts'

/** Raw Cronbach's alpha. Supply item columns in their scored direction. */
export function cronbachAlpha(items: number[][]) {
  columns(items, 2, 2)
  return new AlphaReliability(items).alpha[0]
}

export function testRetest(x: number[], y: number[]) {
  columns([x, y], 2, 2)
  return new CorrReliability(x, y).r[0]
}

/** Spearman–Brown corrected reliability for two sets of half scores. */
export function splitHalf(x: number[], y: number[]) {
  columns([x, y], 2, 2)
  return new HalfReliability(x, y).r[0]
}

/** One column per rater, aligned by subject. */
export function icc(ratings: number[][]) {
  columns(ratings, 2, 3)
  return intraclass(ratings)
}
