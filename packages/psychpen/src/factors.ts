/**
 * Explore factor structure, select the number of factors and estimate total reliability using McDonald’s ω.
 *
 * 探索因子结构，选择因子数并用 McDonald 总 ω 系数估计信度。
 *
 * @module factors
 */

export { tuckerCongruence } from './core/factors/alignment.ts'
export { omega, exploratory, type FactorInput } from './core/factors/index.ts'
export { defaultOmega, possibleFactors } from './core/factors/options.ts'

import { exploratory, omega, type FactorInput } from './core/factors/index.ts'
import { possibleFactors, type FactorExtensions } from './core/factors/options.ts'
import { tx } from './locale.ts'
import { columns, seedValue, choice } from './validation.ts'

/**
 * Factor retention, extraction and rotation for exploratory factor analysis.
 *
 * 探索性因素分析中因子数的确定、因子提取与旋转方式。
 */
export interface EFAOptions extends FactorExtensions {
  /**
   * Number of factors to retain. Omit or set to 0 to use parallel analysis.
   *
   * 保留的因子数。省略或设为 0 时用平行分析确定。
   */
  factors?: number
  /**
   * Use polychoric correlations for ordinal items with up to eight levels. Defaults to Pearson correlations.
   *
   * 对最多八个等级的有序题使用多分相关。默认使用 Pearson 相关。
   */
  ordinal?: boolean
  /**
   * Additional factor counts to compare in the fit table.
   *
   * 在拟合指标表中一并比较的其他因子数。
   */
  compare?: number[]
  /**
   * Extraction method. Defaults to minimum residuals (`minres`).
   *
   * 因子提取方法，默认为最小残差法（`minres`）。
   */
  extraction?: FactorInput['extraction']
  /**
   * Rotation method. Defaults to oblimin, which allows correlated factors.
   *
   * 因子旋转方法，默认使用允许因子相关的 oblimin 斜交旋转。
   */
  rotation?: FactorInput['rotation']
  /**
   * Number of simulated samples for parallel analysis, from 10 to 1,000. Defaults to 100.
   *
   * 平行分析的模拟样本数，取 10 至 1,000，默认为 100。
   */
  iterations?: number
  /**
   * Integer random seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 随机种子，取 0 至 2,147,483,647 之间的整数，默认为 2026。
   */
  seed?: number
  /**
   * Receive progress messages for parallel analysis and loading bootstraps.
   *
   * 接收平行分析和因子载荷 Bootstrap 的进度提示。
   *
   * @param message - Analysis stage, completed iterations and total iterations for that stage.
   *
   * 当前分析阶段、该阶段已完成的次数和总次数。
   */
  onProgress?: (message: string) => void
}

/**
 * Run exploratory factor analysis. The pattern matrix `loadings` has one row per item and one column per factor.
 * `diagnostics` ranks factors by absolute loading (one-based), reports their absolute
 * gap and Hoffman's complexity, and flags cross-loadings. With one factor the gap
 * and secondary loading are null. An all-zero pattern has undefined complexity (NaN).
 * `scores.weights` has one row per item and `scores.values` one row per participant.
 * `bootstrap` reports successful draws and failures by stage, percentile intervals,
 * mean aligned congruence per factor and the proportion retaining each item's primary factor.
 *
 * 做探索性因素分析。
 * 模式载荷矩阵 `loadings` 每行对应一道题，每列对应一个因子。`diagnostics` 按载荷绝对值确定主次因子
 * （编号从 1 开始），给出主次载荷绝对值之差、Hoffman 复杂度和交叉载荷标记。
 * 单因子的载荷差和次载荷为 null。载荷全为零时复杂度无定义（NaN）。
 * `scores.weights` 每行对应一道题，`scores.values` 每行对应一名被试。
 * `bootstrap` 报告有效次数和各阶段失败次数、百分位数区间、各因子对齐后的
 * 平均一致性系数及各题主因子保持不变的比例。
 *
 * @param items - At least three item columns in matching participant order. Complete cases must outnumber items.
 *
 * 每题一列，各列被试顺序一致。至少三题，完整作答人数须多于题数。
 * @param options - Factor count, extraction and rotation settings. Omit `factors` to select the count by parallel analysis.
 *
 * 设置因子数、提取和旋转方法。省略 `factors` 时用平行分析确定因子数。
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
    ...extensions
  } = options
  choice(extraction, ['minres', 'pa', 'ml'])
  choice(rotation, ['none', 'varimax', 'promax', 'geominQ', 'oblimin', 'target'])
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
      ...extensions,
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
 * Estimate McDonald’s total ω.
 * `value` is the reliability estimate. A −1 in `keys` means the model reversed that item.
 *
 * 估计 McDonald 总 ω 系数。
 * `value` 是信度估计值，`keys` 中的 −1 表示模型将该题按反向计分处理。
 *
 * @param items - At least three item columns in matching participant order. Complete cases must outnumber items.
 *
 * 每题一列，各列被试顺序一致。至少三题，完整作答人数须多于题数。
 * @param factors - Positive integer below the item count. Omit to use the count from `defaultOmega`.
 *
 * 小于题数的正整数。省略时由 `defaultOmega` 根据题数确定。
 */
export function omegaTotal(items: number[][], factors?: number) {
  columns(items, 3, items.length + 1)
  if (factors !== undefined && !Number.isInteger(factors))
    throw new RangeError(tx('因子数须为整数', 'Expected an integer factor count'))
  return omega(items, factors)
}
