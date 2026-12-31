/**
 * Fit binary, ordinal and multinomial logistic models and evaluate classification with ROC curves.
 *
 * 拟合二元、有序和多项 Logistic 回归模型，用 ROC 曲线评估分类效果。
 *
 * @module logistic
 */

export { binaryLogit } from './core/regression/binary.ts'
export { categoricalLogit } from './core/regression/categorical.ts'

import { p2z } from './core/distribution/z.ts'
import { tx } from './locale.ts'
import { choice, columns } from './validation.ts'

/**
 * Estimate the ROC curve, AUC, its DeLong standard error and the cutoff that maximizes Youden’s J.
 * Code events as 1 and controls as 0, with at least two observations per class.
 * Set `direction: 'low'` if lower scores indicate an event. Tied pairs contribute 0.5 to the AUC numerator.
 *
 * 估计 ROC 曲线、AUC 及其 DeLong 标准误，并找出约登指数最大的阈值。
 * 事件记为 1，对照记为 0，每类至少两条观测。若得分越低越可能发生事件，设 `direction: 'low'`。
 * 计算 AUC 时，若一例事件与一例对照得分相同，分子加 0.5。
 */
export function roc(
  scores: number[],
  events: number[],
  options: {
    /**
     * Higher scores indicate events by default. Choose `low` if lower scores indicate events.
     *
     * 默认得分越高越可能发生事件。得分越低越可能发生事件时选 `low`。
     */
    direction?: 'high' | 'low'
    /**
     * Additional threshold for `selected`. Scores at the threshold count as positive.
     *
     * 另行指定阈值，在 `selected` 中查看结果。得分恰好等于阈值时判为阳性。
     */
    cutoff?: number
  } = {},
) {
  columns([scores, events])
  const { direction = 'high', cutoff } = options
  if (cutoff !== undefined && !Number.isFinite(cutoff))
    throw new RangeError(tx('请输入有效的阈值', 'Enter a finite cutoff'))
  choice(direction, ['high', 'low'])
  const signed = direction === 'high' ? 1 : -1
  const counts = new Map<number, [number, number]>()
  let pos = 0
  for (let i = 0; i < scores.length; i++) {
    const v = scores[i]
    const idx = events[i]
    if (idx !== 0 && idx !== 1)
      throw new RangeError(tx('请用 0 和 1 编码事件', 'Encode events as 0 or 1'))
    let pair = counts.get(v)
    if (!pair) {
      pair = [0, 0]
      counts.set(v, pair)
    }
    pair[idx]++
    pos += idx
  }
  const neg = scores.length - pos
  if (Math.min(pos, neg) < 2)
    throw new Error(tx('每类至少需要两条记录', 'Each class needs at least two observations.'))
  let tp = 0,
    fp = 0,
    wins = 0
  const curve: [number, number][] = [[0, 0]]
  const points = Array.from(counts.keys())
    .toSorted((a, b) => signed * (b - a))
    .map((v) => {
      const [b, a] = counts.get(v) ?? [0, 0]
      wins += a * (neg - fp - b / 2)
      tp += a
      fp += b
      curve.push([fp / neg, tp / pos])
      return { v, tp, fp, j: tp / pos - fp / neg }
    })
  // Both groups have mean placement equal to the AUC, so DeLong variance can use tie counts directly.
  const auc = wins / (pos * neg)
  let aSS = 0,
    bSS = 0,
    prevTP = 0,
    prevFP = 0
  for (const point of points) {
    const pr = (neg - (point.fp + prevFP) / 2) / neg
    const nr = (point.tp + prevTP) / (2 * pos)
    aSS += (point.tp - prevTP) * (pr - auc) ** 2
    bSS += (point.fp - prevFP) * (nr - auc) ** 2
    prevTP = point.tp
    prevFP = point.fp
  }
  const se = Math.sqrt(aSS / (pos * (pos - 1)) + bSS / (neg * (neg - 1)))
  const margin = p2z(0.975) * se
  function metrics(threshold: number, positives: number, negatives: number) {
    return {
      cutoff: threshold,
      sensitivity: positives / pos,
      specificity: 1 - negatives / neg,
      youden: positives / pos - negatives / neg,
      tp: positives,
      fp: negatives,
      tn: neg - negatives,
      fn: pos - positives,
    }
  }
  const best = points.reduce((a, b) => (a.j >= b.j ? a : b))
  const chosen =
    cutoff === undefined ? undefined : points.findLast((p) => (p.v - cutoff) * signed >= 0)
  return {
    positive: pos,
    negative: neg,
    auc,
    se,
    ci:
      se > 0
        ? ([Math.max(0, auc - margin), Math.min(1, auc + margin)] as [number, number])
        : undefined,
    curve,
    best: metrics(best.v, best.tp, best.fp),
    selected: cutoff === undefined ? undefined : metrics(cutoff, chosen?.tp ?? 0, chosen?.fp ?? 0),
  }
}

import { c2p } from './core/distribution/c.ts'
import { binaryLogit } from './core/regression/binary.ts'
import { categoricalLogit } from './core/regression/categorical.ts'
import { checkpoint, groupCodes, isMatrix, type Group } from './validation.ts'

/**
 * Model and outcome coding for logistic regression.
 *
 * 逻辑回归的模型类型与因变量编码。
 */
export interface LogisticOptions {
  /**
   * Binary by default. Choose ordinal or multinomial for 3–30 levels.
   *
   * 默认为二元模型。因变量有 3 至 30 个水平时，选用有序或多项模型。
   */
  kind?: 'binary' | 'ordinal' | 'multinomial'
  /**
   * Outcome levels in ascending numeric or lexical order by default. Binary models use the second
   * level as the event and multinomial models the first as the baseline.
   *
   * 因变量水平默认按数值或字典序升序排列。二元模型以第二个水平为事件，多项模型以第一个水平为参照。
   */
  levels?: Group[]
}

/**
 * Fit binary (default), ordinal or multinomial logistic regression and estimate odds ratios.
 * Supply one column per predictor without an intercept. Binary models treat the second level as the event.
 *
 * 拟合二元（默认）、有序或多项逻辑回归，估计比值比。每个自变量传入一列，无需添加截距列。
 * 二元模型将因变量的第二个水平视为事件。
 */
export async function logisticRegression(
  x: number[] | number[][],
  y: Group[],
  options: LogisticOptions = {},
) {
  const predictors = isMatrix(x) ? x : [x]
  const n = columns(predictors, 1, predictors.length + 2)
  const order =
    options.levels ??
    [...new Set(y)].toSorted((a, b) =>
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : String(a) < String(b)
          ? -1
          : String(a) > String(b)
            ? 1
            : 0,
    )
  const { levels, codes } = groupCodes(y, n, order)
  const kind = options.kind ?? 'binary'
  if (
    !['binary', 'ordinal', 'multinomial'].includes(kind) ||
    (kind === 'binary') !== (levels.length === 2) ||
    levels.length > 30 ||
    (predictors.length + 1) * levels.length > 500
  )
    throw new RangeError(
      tx('请检查因变量水平数和预测变量数', 'Check the number of outcome levels and predictors'),
    )
  const ordered = kind === 'ordinal'
  const result =
    kind === 'binary'
      ? await binaryLogit(codes, predictors, predictors.length, checkpoint)
      : await categoricalLogit(codes, predictors, levels.length, ordered, checkpoint)
  const [chiSquare, df, aic, bic] = result.likelihood
  const coefficients = result.test.map(([level, estimate, se, z, p], i) => {
    const j = ordered ? i : (i % (predictors.length + 1)) - 1
    const threshold = ordered && i >= predictors.length
    return {
      level: ordered ? undefined : levels[level],
      predictor: j < 0 || threshold ? undefined : j,
      term: threshold ? 'threshold' : j === -1 ? 'intercept' : 'slope',
      cut: threshold ? levels[i - predictors.length] : undefined,
      estimate,
      se,
      z,
      p,
      oddsRatio: Math.exp(estimate),
    }
  })
  return {
    levels,
    coefficients,
    chiSquare,
    df,
    p: c2p(chiSquare, df),
    aic,
    bic,
    prediction: result.prediction,
  }
}
