import { fisherExact as exactTable } from './core/nonparam/rank.ts'
export { ranks, spearman as spearmanRanks } from './core/nonparam/rank.ts'
export * from './core/nonparam/rankTests.ts'

import { rankComparison, rankSummary } from './core/nonparam/rankTests.ts'
import type { Alternative } from './core/ttest/inference.ts'
import { tx } from './locale.ts'
import { vector, columns, tableTotal } from './validation.ts'

/** Compare independent samples using the first sample’s U statistic. 比较两个独立样本，报告第一个样本的 U 统计量。 */
export function mannWhitney(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  vector(x)
  vector(y)
  return rankComparison(false, alternative)(x, y)
}

/** Test paired differences x − y using signed ranks, omitting zeros. 对配对差值 x − y 做符号秩检验，剔除零差值。 */
export function wilcoxon(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  columns([x, y])
  return rankComparison(true, alternative)(x, y)
}

export function kruskalWallis(samples: number[][]) {
  if (samples.length < 2) throw new RangeError(tx('至少需要两组', 'Supply at least two groups'))
  for (const v of samples) vector(v)
  const { meanRanks, statistic, df, p } = rankSummary(samples, false)
  return { meanRanks, statistic, df, p }
}

/** Use one column per condition, with participants in the same order. 每个条件一列，各列的被试顺序须一致。 */
export function friedman(samples: number[][]) {
  columns(samples, 2, 2)
  const { meanRanks, statistic, df, p } = rankSummary(samples, true)
  return { meanRanks, statistic, df, p }
}

export function fisherExact(table: number[][]) {
  tableTotal(table)
  if (table.length !== 2 || table[0].length !== 2)
    throw new RangeError(
      tx('Fisher 检验需要 2 × 2 列联表', 'Fisher’s exact test needs a 2 × 2 table'),
    )
  return exactTable(table)
}
