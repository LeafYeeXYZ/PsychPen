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
 * Use `'greater'` to test whether `x` tends to exceed `y`. The p-value is exact when each sample has fewer than 50 observations.
 *
 * 用 Mann–Whitney U 检验比较两个独立样本。`statistic` 是样本 `x` 的 U 值。
 * 选择 `'greater'` 可检验 `x` 是否倾向于大于 `y`。两组样本量都小于 50 时，返回精确 p 值。
 */
export function mannWhitney(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  vector(x)
  vector(y)
  return rankComparison(false, alternative)(x, y)
}

/**
 * Test paired differences `x[i] − y[i]` using Wilcoxon signed ranks. Use `'greater'` for a positive shift.
 * Zero differences are excluded. If all differences are zero, `statistic` and `p` are `NaN`.
 *
 * 对配对差值 `x[i] − y[i]` 做 Wilcoxon 符号秩检验。选择 `'greater'` 可检验差值分布的中心是否大于零。
 * 计算时剔除零差值。若所有差值均为零，`statistic` 和 `p` 均为 `NaN`。
 */
export function wilcoxon(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  columns([x, y])
  return rankComparison(true, alternative)(x, y)
}

/**
 * Compare two or more independent groups by ranking all observations together.
 * Supply one array per group. `meanRanks` follows the input order.
 *
 * 用 Kruskal–Wallis 检验比较两个或更多独立组。每组传入一个数组，所有观测值一起编秩。
 * `meanRanks` 按输入顺序给出各组的平均秩。
 */
export function kruskalWallis(samples: number[][]) {
  if (samples.length < 2) throw new RangeError(tx('至少需要两组', 'Supply at least two groups'))
  for (const v of samples) vector(v)
  const { meanRanks, statistic, df, p } = rankSummary(samples, false)
  return { meanRanks, statistic, df, p }
}

/**
 * Compare conditions by ranking each participant’s scores across conditions.
 * Supply one column per condition in the same participant order. `meanRanks` follows the column order.
 *
 * 用 Friedman 检验比较不同条件，在每名被试内对各条件的得分编秩。
 * 每个条件一列，各列的被试顺序须一致。`meanRanks` 按列给出各条件的平均秩。
 */
export function friedman(samples: number[][]) {
  columns(samples, 2, 2)
  const { meanRanks, statistic, df, p } = rankSummary(samples, true)
  return { meanRanks, statistic, df, p }
}

/**
 * Return the two-sided Fisher exact p-value for a 2 × 2 table of nonnegative integer counts.
 *
 * 传入由非负整数频数组成的 2 × 2 列联表，返回 Fisher 精确检验的双侧 p 值。
 */
export function fisherExact(table: number[][]) {
  tableTotal(table)
  if (table.length !== 2 || table[0].length !== 2)
    throw new RangeError(
      tx('Fisher 检验需要 2 × 2 列联表', 'Fisher’s exact test needs a 2 × 2 table'),
    )
  return exactTable(table)
}
