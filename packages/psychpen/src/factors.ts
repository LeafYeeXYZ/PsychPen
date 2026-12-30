export * from './core/factors/index.ts'
export * from './core/factors/options.ts'

import { exploratory, omega, type FactorInput } from './core/factors/index.ts'
import { possibleFactors } from './core/factors/options.ts'
import { tx } from './locale.ts'
import { columns, seedValue, choice } from './validation.ts'

export interface EFAOptions {
  factors?: number
  ordinal?: boolean
  compare?: number[]
  extraction?: FactorInput['extraction']
  rotation?: FactorInput['rotation']
  iterations?: number
  seed?: number
  onProgress?: (message: string) => void
}

/**
 * Run exploratory factor analysis on one column per item. Omit `factors` to select the count
 * by parallel analysis. Each row of `loadings` gives one item's loadings across factors.
 *
 * 做探索性因素分析时，每道题传入一列得分。省略 `factors` 时用平行分析确定因子数。
 * `loadings` 的每一行给出一道题在各因子上的载荷。
 */
export function efa(items: number[][], options: EFAOptions = {}) {
  columns(items, 3, items.length + 1)
  const {
    ordinal = false,
    factors = 0,
    compare = [],
    extraction = 'minres',
    rotation = 'oblimin',
    iterations = 100,
    seed = 2026,
    onProgress,
  } = options
  choice(extraction, ['minres', 'pa', 'ml'])
  choice(rotation, ['none', 'varimax', 'promax', 'geominQ', 'oblimin'])
  const allowed = possibleFactors(items.length)
  if ((factors !== 0 && !allowed.includes(factors)) || compare.some((k) => !allowed.includes(k)))
    throw new RangeError(tx('请检查因子数', 'Check the number of factors'))
  if (!Number.isInteger(iterations) || iterations < 10 || iterations > 1000)
    throw new RangeError(
      tx('平行分析次数应为 10 至 1000', 'Use 10–1,000 parallel analysis iterations'),
    )
  if (ordinal && items.some((v) => new Set(v).size > 8))
    throw new RangeError(tx('有序题最多 8 个水平', 'Ordinal items may have up to eight levels'))
  const result = exploratory(
    {
      columns: items.map((c) => new Float64Array(c)),
      ordinal,
      requested: factors,
      compare,
      extraction,
      rotation,
      iterations,
      seed: seedValue(seed),
    },
    onProgress,
  )
  return { ...result, loadings: result.items.map((row) => row.slice(3)) }
}

/**
 * Estimate McDonald’s total ω from at least three item columns, with more complete cases than items.
 * `value` is the reliability estimate. A −1 in `keys` means the model reversed that item.
 *
 * 估计 McDonald 总 ω 系数。每题一列，至少三题，完整作答人数须多于题数。
 * `value` 是信度估计值，`keys` 中的 −1 表示模型将该题按反向计分处理。
 */
export function omegaTotal(items: number[][], factors?: number) {
  columns(items, 3, items.length + 1)
  if (factors !== undefined && !Number.isInteger(factors))
    throw new RangeError(tx('因子数须为整数', 'Expected an integer factor count'))
  return omega(items, factors)
}
