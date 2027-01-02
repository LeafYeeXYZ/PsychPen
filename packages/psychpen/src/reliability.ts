/**
 * Estimate internal consistency, test–retest reliability and agreement between raters.
 *
 * 估计内部一致性、重测信度和评分者间一致性。
 *
 * @module reliability
 */

export {
  scaleScorer,
  type ScaleDimension,
  type ScaleScoringRule,
  type ScalePartScore,
  type ScaleScore,
} from './core/reliability/scoring.ts'
export { CorrReliability, HalfReliability, AlphaReliability } from './core/reliability/index.ts'
export { intraclass } from './core/reliability/icc.ts'

import { sortedCopy, sum } from './core/base.ts'
import { isNegligibleSS } from './core/center.ts'
import { p2z } from './core/distribution/z.ts'
import { meanOffset } from './core/moments.ts'
import { scaleSummary } from './core/reliability/totals.ts'
import { tx } from './locale.ts'
import { choice, columns, invalidValue, tableTotal } from './validation.ts'

/**
 * Estimate Cohen’s κ for two raters.
 *
 * 估计两名评分者的 Cohen’s κ。
 *
 * @param counts - Square table of nonnegative integer counts. Rows and columns represent the two raters, with at least two categories in the same order.
 *
 * 非负整数频数方阵。行和列分别表示两名评分者的分类，类别至少两种且顺序相同。
 *
 * @param weight - Use `'none'` (default) for unweighted κ. For ordered categories, weight disagreement by distance (`'linear'`) or squared distance (`'quadratic'`).
 *
 * 默认不加权（`'none'`）。有序类别可按类别间距（`'linear'`）或间距平方（`'quadratic'`）对不一致程度加权。
 *
 * @returns Observed and expected agreement, κ and its standard error. The 95% interval is `undefined` when the standard error is zero.
 *
 * 实际一致率、期望一致率、κ 及其标准误。标准误为零时，95% 置信区间为 `undefined`。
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
      // The reversal intercept cancels in every centered score. Adding it here can erase variation.
      if (flipped) flipped.push(-v)
    }
    return flipped ?? col
  })
  const {
    columns: working,
    unit,
    total,
    totalMean: signedMean,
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
  const restore = (v: number) => (half === 1 ? lower + (upper + v) : lower + upper + v)
  for (const i of reverse) means[i] = restore(means[i])
  const totalMean = reverse.length ? sum(means) : signedMean
  const sorted = sortedCopy(total)
  const m = Math.max(1, Math.round(n * 0.27))
  // Bound roundoff in shifted totals by both the score range and the centered item norm.
  const magnitude = Math.min((span / unit / half) * k, Math.sqrt(sv) * Math.sqrt(2 * k * (n - 1)))
  const tolerance = Number.EPSILON * (k + 1) * magnitude
  // Ties share the remaining tail weight equally, even when both tails have the same cutoff.
  function tailWeight(index: number, direction: number) {
    const cutoff = sorted[index]
    let first = index,
      last = index
    while (cutoff - sorted[first - 1] <= tolerance) first--
    while (sorted[last + 1] - cutoff <= tolerance) last++
    const beyond = direction < 0 ? first : n - 1 - last
    const fraction = (m - beyond) / (last - first + 1)
    return (v: number) =>
      Math.abs(v - cutoff) <= tolerance ? fraction : Number((v - cutoff) * direction > 0)
  }
  const low = tailWeight(m - 1, -1),
    high = tailWeight(n - m, 1)
  const weights = new Float64Array(n)
  for (let i = 0; i < n; i++) weights[i] = high(total[i]) - low(total[i])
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
    const variance = squares / (n - 1)
    const vr = isNegligibleSS(variance, sv - vs[i]) ? 0 : variance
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
  for (const i of reverse) {
    const col = items[i]
    for (let j = 0; j < n; j++) col[j] = restore(col[j])
  }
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
 * Compute raw Cronbach’s α after reverse scoring.
 *
 * 用已完成反向计分的得分计算未标准化的 Cronbach’s α。
 *
 * @param items - One column per item, with at least two items and two participants in matching order. Total scores must vary.
 *
 * 每题一列，至少两题、两名被试。各列的被试顺序须一致，总分须有变异。
 */
export function cronbachAlpha(items: number[][]) {
  return new AlphaReliability(items).alpha[0]
}

/**
 * Estimate test–retest reliability as the Pearson correlation between scores on two occasions.
 *
 * 用两次测验得分的 Pearson 相关系数估计重测信度。
 *
 * @param x - First-occasion scores for at least two participants.
 *
 * 至少两名被试的首次测验得分。
 *
 * @param y - Retest scores in matching participant order. Scores must vary on both occasions.
 *
 * 按相同被试顺序排列的重测得分。两次测验得分均须有变异。
 */
export function testRetest(x: number[], y: number[]) {
  columns([x, y], 2, 2)
  return pairedCorrelation(x, y)
}

/**
 * Estimate full-test reliability from the correlation between half scores using the Spearman–Brown correction.
 *
 * 对两半测验得分的相关系数作 Spearman–Brown 校正，估计整份测验的信度。
 *
 * @param x - First-half totals for at least two participants.
 *
 * 至少两名被试的前半测验总分。
 *
 * @param y - Second-half totals for the same participants in matching order. Both halves must vary.
 *
 * 按相同被试顺序排列的后半测验总分。两半测验的总分均须有变异。
 *
 * @throws If the halves are perfectly negatively correlated, the correction is undefined.
 *
 * 两半测验得分完全负相关时无法校正，会抛出错误。
 */
export function splitHalf(x: number[], y: number[]) {
  return spearmanBrown(testRetest(x, y))
}

/**
 * Estimate interrater reliability with intraclass correlations and 95% confidence intervals.
 *
 * 用组内相关系数及其 95% 置信区间估计评分者间信度。
 *
 * @param ratings - At least two complete rater columns, each covering the same three or more subjects in matching order.
 *
 * 每名评分者一列，至少两列。各列按相同顺序列出至少三名对象的完整评分。
 *
 * @returns Models 1–3 for single ratings, then models 1–3 for mean ratings.
 *
 * 前三项对应单次评分，后三项对应平均评分，均按模型 1、2、3 排列。
 */
export function icc(ratings: number[][]) {
  columns(ratings, 2, 3)
  return intraclass(ratings)
}
