/**
 * Rank observations and compare independent or paired samples with nonparametric tests.
 *
 * 计算秩次，用非参数检验比较独立样本或配对样本。
 *
 * @module ranks
 */

export {
  medianTest,
  cochranQ,
  twoSampleKS,
  type MedianTestResult,
  type CochranQResult,
  type TwoSampleKSResult,
} from './core/nonparam/omnibus.ts'
export { signTest, type SignTestResult } from './core/nonparam/binomial.ts'
import { fisherExact as exactTable } from './core/nonparam/rank.ts'
export { ranks, spearman as spearmanRanks } from './core/nonparam/rank.ts'
export { rankComparison, rankSummary } from './core/nonparam/rankTests.ts'

import { rankComparison, rankSummary } from './core/nonparam/rankTests.ts'
import type { Alternative } from './core/ttest/inference.ts'
import { tx } from './locale.ts'
import { vector, columns, tableTotal } from './validation.ts'

/**
 * Compare two independent samples. `statistic` is the Mann–Whitney U for `x`.
 * The p-value is exact when each sample has fewer than 50 observations.
 *
 * 用 Mann–Whitney U 检验比较两个独立样本。`statistic` 是样本 `x` 的 U 值。
 * 两组样本量都小于 50 时，返回精确 p 值。
 *
 * @param x - First nonempty sample of finite values.
 *
 * 第一组观测值，不能为空且各值须为有限数。
 * @param y - Second nonempty sample of finite values. Group sizes may differ.
 *
 * 第二组观测值，不能为空且各值须为有限数。两组样本量可不同。
 * @param alternative - Defaults to two-sided. Use `'greater'` to test whether `x` tends to exceed `y`.
 *
 * 默认双侧。选择 `'greater'` 可检验 `x` 是否倾向于大于 `y`。
 */
export function mannWhitney(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  vector(x)
  vector(y)
  return rankComparison(false, alternative)(x, y)
}

/**
 * Test paired differences `x[i] − y[i]` using Wilcoxon signed ranks.
 * Zero differences are excluded. If all differences are zero, `statistic` and `p` are `NaN`.
 *
 * 对配对差值 `x[i] − y[i]` 做 Wilcoxon 符号秩检验。
 * 计算时剔除零差值。若所有差值均为零，`statistic` 和 `p` 均为 `NaN`。
 *
 * @param x - First measurement in each pair, with at least one complete pair.
 *
 * 每对观测中的第一个测量值，至少需要一对完整观测。
 * @param y - Second measurement in each pair, in the same order as `x`.
 *
 * 每对观测中的第二个测量值，须与 `x` 逐行对齐。
 * @param alternative - Defaults to two-sided. Use `'greater'` to test for a positive shift.
 *
 * 默认双侧。选择 `'greater'` 可检验差值分布的中心是否大于零。
 */
export function wilcoxon(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  columns([x, y])
  return rankComparison(true, alternative)(x, y)
}

/**
 * Rank all observations together for the Kruskal–Wallis test. `meanRanks` follows the group order.
 *
 * 将所有观测值合并编秩，做 Kruskal–Wallis 检验。`meanRanks` 按输入顺序给出各组的平均秩。
 *
 * @param samples - At least two independent groups, each a nonempty array of finite values.
 *
 * 至少两个独立组，每组传入一个非空数组，各值须为有限数。
 */
export function kruskalWallis(samples: number[][]) {
  if (samples.length < 2) throw new RangeError(tx('至少需要两组', 'Supply at least two groups'))
  for (const v of samples) vector(v)
  const { meanRanks, statistic, df, p } = rankSummary(samples, false)
  return { meanRanks, statistic, df, p }
}

/**
 * Rank scores within participants for the Friedman test. `meanRanks` follows the column order.
 *
 * 在每名被试内对各条件的得分编秩，做 Friedman 检验。`meanRanks` 按列给出各条件的平均秩。
 *
 * @param samples - One column per condition in the same participant order. Supply at least two conditions and two participants.
 *
 * 每个条件一列，各列的被试顺序须一致。至少需要两个条件和两名被试。
 */
export function friedman(samples: number[][]) {
  columns(samples, 2, 2)
  const { meanRanks, statistic, df, p } = rankSummary(samples, true)
  return { meanRanks, statistic, df, p }
}

/**
 * Return the two-sided Fisher exact p-value conditional on the row and column totals.
 *
 * 固定行列边际频数，返回 Fisher 精确检验的双侧 p 值。
 *
 * @param table - Two rows of two nonnegative integer counts each, with a positive grand total.
 *
 * 2 × 2 列联表，每格为非负整数，总频数须为正。
 */
export function fisherExact(table: number[][]) {
  tableTotal(table)
  if (table.length !== 2 || table[0].length !== 2)
    throw new RangeError(
      tx('Fisher 检验需要 2 × 2 列联表', 'Fisher’s exact test needs a 2 × 2 table'),
    )
  return exactTable(table)
}
