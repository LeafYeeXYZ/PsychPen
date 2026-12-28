import { fisherExact as exactTable } from './core/nonparam/rank.ts'
export { ranks, spearman as spearmanRanks } from './core/nonparam/rank.ts'
export * from './core/nonparam/rankTests.ts'

import { rankComparison, rankSummary } from './core/nonparam/rankTests.ts'
import type { Alternative } from './core/ttest/inference.ts'
import { tx } from './locale.ts'
import { vector, columns, tableTotal } from './validation.ts'

/** Two independent samples. The statistic is U for the first sample. */
export function mannWhitney(x: number[], y: number[], alternative: Alternative = 'two.sided') {
  vector(x)
  vector(y)
  return rankComparison(false, alternative)(x, y)
}

/** Paired signed ranks of x − y, excluding zero differences. */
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

/** Repeated observations. Each column is a condition in the same participant order. */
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
