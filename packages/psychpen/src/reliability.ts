/**
 * Estimate internal consistency, test–retest reliability and agreement between raters.
 *
 * 估计内部一致性、重测信度和评分者间一致性。
 *
 * @module reliability
 */

export { CorrReliability, HalfReliability, AlphaReliability } from './core/reliability/index.ts'
export { intraclass } from './core/reliability/icc.ts'

import { sortedCopy } from './core/base.ts'
import { p2z } from './core/distribution/z.ts'
import { meanOffset } from './core/moments.ts'
import { scaleSummary } from './core/reliability/totals.ts'
import { tx } from './locale.ts'
import { choice, columns, invalidValue, tableTotal } from './validation.ts'

/**
 * Estimate Cohen’s kappa for two raters from a square count table. Use the same category order for rows and columns.
 *
 * 用方形频数表估计两名评分者的 Cohen’s κ。行和列的类别顺序须一致。
 */
export function kappa(counts: number[][], weight: 'none' | 'linear' | 'quadratic' = 'none') {
  choice(weight, ['none', 'linear', 'quadratic'])
  const n = tableTotal(counts)
  if (counts.length !== counts[0].length)
    throw new RangeError(tx('Kappa 需要方阵', 'Kappa requires a square table'))
  const k = counts.length
  // Disagreement weights depend only on category distance, so a single vector suffices.
  const distances = counts.map((_, i) => {
    if (weight === 'none') return Number(i !== 0)
    const d = i / (k - 1)
    return weight === 'linear' ? d : d * d
  })
  const a = Array<number>(k).fill(0),
    b = Array<number>(k).fill(0)
  let obs = 0
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const count = counts[i][j]
      a[i] += count
      b[j] += count
      obs += count * distances[Math.abs(i - j)]
    }
  }
  obs /= n
  const expectedA = Array<number>(k).fill(0),
    expectedB = Array<number>(k).fill(0)
  let exp = 0
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const d = distances[Math.abs(i - j)]
      expectedA[i] += d * (b[j] / n)
      expectedB[j] += d * (a[i] / n)
    }
    exp += expectedA[i] * (a[i] / n)
  }
  if (!(exp > 0))
    throw new Error(
      tx(
        '两列没有可比较的类别变化',
        'No comparable variation in categories across the two columns.',
      ),
    )
  const ratio = obs / exp
  const value = 1 - ratio
  // The multinomial delta-method gradient has weighted mean obs / exp. Center before squaring.
  let variance = 0
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      if (!counts[i][j]) continue
      const d = ratio * (expectedA[i] + expectedB[j] - exp) - distances[Math.abs(i - j)]
      variance += counts[i][j] * d * d
    }
  }
  const se = Math.sqrt(variance) / (n * exp)
  const margin = p2z(0.975) * se
  return {
    n,
    observed: 1 - obs,
    expected: 1 - exp,
    kappa: value,
    se,
    ci:
      se > 0
        ? ([Math.max(-1, value - margin), Math.min(1, value + margin)] as [number, number])
        : undefined,
  }
}

/**
 * Estimate scale reliability and item discrimination. Each item's `citc` is its correlation
 * with the sum of the other items.
 *
 * 估计量表信度和各题的区分度。每题的 `citc` 是该题得分与其余题目总分的相关系数。
 *
 * @param data - One column per item, with at least two items and three complete cases.
 *
 * 每题一列，至少两题、三条完整记录。
 *
 * @param options - Score limits and reverse scoring for the scale.
 *
 * 量表的计分范围和反向计分设置。
 */
export function itemAnalysis(
  data: number[][],
  {
    lower,
    upper,
    reverse = [],
  }: {
    /**
     * Lowest permitted item score.
     *
     * 题目允许的最低分。
     */
    lower: number
    /**
     * Highest permitted item score, strictly greater than `lower`.
     *
     * 题目允许的最高分，须大于 `lower`。
     */
    upper: number
    /**
     * Distinct zero-based indices of items to reverse. Defaults to none.
     *
     * 反向题索引，从 0 开始，不可重复。默认不反向计分。
     */
    reverse?: number[]
  },
) {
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
  const n = data[0].length,
    k = data.length
  if (n < 3)
    throw new Error(tx('至少需要三条完整记录', 'At least three complete cases are required.'))
  const half = Number.isFinite(upper - lower) ? 1 : 0.5
  const span = upper * half - lower * half
  const items = data.map((col, i) => {
    if (col.length !== n)
      throw new RangeError(tx('各列行数须相同', 'Columns must have the same length'))
    const flipped: number[] | undefined = reverse.includes(i) ? [] : undefined
    for (let j = 0; j < n; j++) {
      const v = col[j]
      if (!Number.isFinite(v)) invalidValue()
      if (v < lower || v > upper)
        throw new Error(
          tx(
            '存在超出计分范围的值，请核对缺失编码及上下限',
            'Some values fall outside the scoring range. Check missing codes and score bounds.',
          ),
        )
      if (flipped) flipped.push(half === 1 ? lower + (upper - v) : lower + upper - v)
    }
    return flipped ?? col
  })
  const {
    columns: working,
    unit,
    total,
    totalMean,
    vt,
    means,
    offsets,
    vs,
    sv,
  } = scaleSummary(items)
  if (!(vt > 0))
    throw new Error(
      tx('总分没有变异，请检查计分方向', 'Total scores are constant. Check scoring directions.'),
    )
  const alpha = (k / (k - 1)) * (1 - sv / vt)
  const sorted = sortedCopy(total)
  const m = Math.max(1, Math.round(n * 0.27))
  // Ties share the remaining tail weight equally, even when both tails have the same cutoff.
  function tailWeight(index: number, direction: number) {
    const cutoff = sorted[index]
    let first = index,
      last = index
    while (sorted[first - 1] === cutoff) first--
    while (sorted[last + 1] === cutoff) last++
    const beyond = direction < 0 ? first : n - 1 - last
    const fraction = (m - beyond) / (last - first + 1)
    return (v: number) => (v === cutoff ? fraction : Number((v - cutoff) * direction > 0))
  }
  const low = tailWeight(m - 1, -1),
    high = tailWeight(n - m, 1)
  const weights = total.map((v) => high(v) - low(v))
  const rest = new Float64Array(n)
  const details = working.map((col, i) => {
    let contrast = 0
    for (let j = 0; j < n; j++) {
      const shifted = col[j] - col[0]
      rest[j] = total[j] - shifted
      contrast += weights[j] * shifted
    }
    // Item and total scores both use the first observation as origin, so rest[0] is zero.
    const center = meanOffset(rest)
    let squares = 0,
      cross = 0
    for (let j = 0; j < n; j++) {
      const d = rest[j] - center
      squares += d * d
      cross += d * (col[j] - col[0] - offsets[i])
    }
    const vr = squares / (n - 1)
    const deleted = k > 2 && vr > 0 ? ((k - 1) / (k - 2)) * (1 - (sv - vs[i]) / vr) : NaN
    return {
      reversed: reverse.includes(i),
      mean: means[i],
      sd: Math.sqrt(vs[i]) * unit,
      difficulty: (means[i] * half - lower * half) / span,
      discrimination: ((contrast / m) * (unit * half)) / span,
      citc: vs[i] > 0 && vr > 0 ? cross / (Math.sqrt(vs[i] * (n - 1)) * Math.sqrt(squares)) : NaN,
      alphaIfDeleted: deleted,
    }
  })
  return {
    n,
    k,
    alpha,
    totalMean,
    totalSD: Math.sqrt(vt) * unit,
    itemMean: totalMean / k,
    tailSize: m,
    details,
    scores: items,
  }
}

import { AlphaReliability } from './core/reliability/alpha.ts'
import { pairedCorrelation } from './core/reliability/corr.ts'
import { spearmanBrown } from './core/reliability/half.ts'
import { intraclass } from './core/reliability/icc.ts'

/**
 * Compute raw Cronbach’s α from item columns after reverse scoring.
 *
 * 用已完成反向计分的各题得分列计算未标准化的 Cronbach’s α。
 */
export function cronbachAlpha(items: number[][]) {
  return new AlphaReliability(items).alpha[0]
}

/**
 * Estimate test–retest reliability as the Pearson correlation between two sets of scores.
 * Keep participants in the same order. Scores must vary on both occasions.
 *
 * 用两次得分的 Pearson 相关系数估计重测信度。两列的被试顺序须一致，且每列得分都要有变异。
 */
export function testRetest(x: number[], y: number[]) {
  columns([x, y], 2, 2)
  return pairedCorrelation(x, y)
}

/**
 * Apply the Spearman–Brown correction to the correlation between half scores.
 *
 * 对两半测验得分的相关系数作 Spearman–Brown 校正。
 */
export function splitHalf(x: number[], y: number[]) {
  return spearmanBrown(testRetest(x, y))
}

/**
 * Estimate interrater reliability from one column per rater, with subjects in the same order.
 * The six ICCs cover models 1–3 for single ratings, then models 1–3 for mean ratings.
 *
 * 估计评分者间信度。每名评分者一列，各列的评分对象顺序须一致。
 * 前三个组内相关系数对应单次评分，后三个对应平均评分，均按模型 1、2、3 排列。
 */
export function icc(ratings: number[][]) {
  columns(ratings, 2, 3)
  return intraclass(ratings)
}
