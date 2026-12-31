import { tx } from '../../locale.ts'
import { seedValue } from '../../validation.ts'
import type { Observation } from '../groups.ts'
import type { Plan } from '../parallel/jobs.ts'
import type { SemFit, SemMoments } from './advanced.ts'
import type { MeasurementOptions } from './measurement.ts'
import type { SemModel } from './specification.ts'
import { validityBootstrap } from './validityBootstrap.ts'
import { indices } from './validityIndices.ts'

/**
 * Unit-weighted sum with model-implied variances and covariances.
 *
 * 按模型隐含方差和协方差计算的等权总分。
 *
 * @inline
 */
interface Composite {
  /**
   * Reliability of the sum of standardized indicators. Trait variance excludes method effects.
   * Both general and specific factors contribute in a bifactor model.
   *
   * 标准化指标之和的信度。特质方差不含方法效应。双因子模型同时计入一般因子和特殊因子。
   */
  cr: number
  /**
   * Reliability of the sum in original units for continuous items only.
   *
   * 原始单位下总分的信度，仅适用于连续题。
   */
  rawCr?: number
  /**
   * 95% percentile interval for standardized composite reliability.
   *
   * 标准化组合信度的 95% 百分位置信区间。
   */
  crCI?: [number, number]
}

/**
 * Precision of measurement for an individual construct.
 *
 * 单个构念的测量精度。
 *
 * @inline
 */
interface Construct {
  /**
   * Factor name.
   *
   * 因子名。
   */
  name: string
  /**
   * Model correlation of the factor with its linear regression score using all indicators.
   *
   * 因子与基于全部指标的线性回归得分之间的模型相关。
   */
  fd: number
  /**
   * Construct replicability from the standardized loading column. For a second-order
   * factor the indicators are the first-order factors. Omitted with methods or correlated errors.
   *
   * 根据单列标准化载荷计算的构念可复制性。二阶因子以一阶因子为指标。
   * 有方法因子或相关残差时不提供。
   */
  h?: number
}

/**
 * Quality of a proper, locally identified measurement model. WLSMV estimates refer
 * to continuous latent responses underlying the ordered categories.
 *
 * 解恰当且局部识别的测量模型的信效度。WLSMV 估计针对有序类别背后的连续潜在反应。
 */
export interface MeasurementValidity {
  /**
   * Composite over all indicators, each counted once.
   *
   * 全部指标组成的总分，每个指标只计一次。
   */
  total: Composite
  /**
   * Traits or specific factors in the order supplied.
   *
   * 按输入顺序排列的特质或特殊因子。
   */
  factors: (Composite &
    Construct & {
      /**
       * Mean squared standardized loading for CFA and first-order blocks of second-order models.
       *
       * CFA 或二阶模型中一阶因子的标准化载荷平方均值。
       */
      ave?: number
      /**
       * 95% percentile interval for average variance extracted.
       *
       * 平均方差提取量的 95% 百分位置信区间。
       */
      aveCI?: [number, number]
      /**
       * Share of standardized subscale variance due solely to its specific factor.
       *
       * 标准化分量表方差中仅归因于该特殊因子的比例。
       */
      omegaHS?: number
      /**
       * Specific factor share of subscale variance in original continuous item units.
       *
       * 连续题原始单位下特殊因子对分量表方差的贡献比例。
       */
      rawOmegaHS?: number
    })[]
  /**
   * Absolute sample correlations for simple item blocks only. WLSMV uses polychoric correlations.
   *
   * 仅对简单结构的题组使用样本相关绝对值。WLSMV 使用多分相关。
   */
  htmt: {
    /**
     * First factor name.
     *
     * 第一个因子名。
     */
    first: string
    /**
     * Second factor name.
     *
     * 第二个因子名。
     */
    second: string
    /**
     * Ratio of the between-block mean to the geometric mean of the two within-block means.
     * NaN when either within-block mean is zero.
     *
     * 组间均值与两个组内均值的几何平均数之比。任一组内均值为零时返回 NaN。
     */
    estimate: number
    /**
     * 95% percentile interval for HTMT.
     *
     * HTMT 的 95% 百分位置信区间。
     */
    ci?: [number, number]
  }[]
  /**
   * General factor in a second-order or bifactor model. Only bifactor models partition common variance.
   *
   * 二阶或双因子模型的一般因子。仅双因子模型分解共同方差。
   */
  general?: Construct & {
    /**
     * General factor share of the variance of the standardized sum.
     *
     * 标准化题总分方差中一般因子的贡献比例。
     */
    omegaH?: number
    /**
     * General factor share of total variance in original continuous item units.
     *
     * 连续题原始单位下总分方差中一般因子的贡献比例。
     */
    rawOmegaH?: number
    /**
     * General factor share of standardized common variance.
     *
     * 标准化共同方差中一般因子的贡献比例。
     */
    ecv?: number
    /**
     * Fraction of pairs assigned to distinct specific factors. Omitted with correlated errors.
     *
     * 分属不同特殊因子的题对比例。有相关残差时不提供。
     */
    puc?: number
    /**
     * Item-level decomposition in model order.
     *
     * 按模型顺序排列的题目方差分解。
     */
    items?: {
      /**
       * Indicator name.
       *
       * 指标名。
       */
      item: string
      /**
       * General factor share of the item's common variance. NaN for zero communality.
       *
       * 题目共同方差中一般因子的贡献比例。共同度为零时返回 NaN。
       */
      iecv: number
    }[]
  }
  /**
   * Complete-case row resampling. Intervals require at least 90% usable joint draws.
   *
   * 对完整记录按行重抽样。联合有效次数至少达到 90% 才报告区间。
   */
  bootstrap?: {
    /**
     * Number of draws requested.
     *
     * 指定的重抽样次数。
     */
    requested: number
    /**
     * Number of draws used for every interval.
     *
     * 各区间共用的有效次数。
     */
    used: number
    /**
     * Mutually exclusive reasons for discarding a draw.
     *
     * 每次无效抽样只记一个原因。
     */
    failed: {
      /**
       * Fit errors, including nonconvergence.
       *
       * 拟合失败，包括未收敛。
       */
      fit: number
      /**
       * Improper or unidentified fit.
       *
       * 解不恰当或模型未识别。
       */
      improper: number
      /**
       * Loss of at least one ordinal category.
       *
       * 至少一个有序类别缺失。
       */
      categories: number
      /**
       * At least one interval statistic was undefined.
       *
       * 至少一个区间统计量无定义。
       */
      undefined: number
    }
  }
}

export function validateResampling({ bootstrap = 0, seed = 2026 }: MeasurementOptions) {
  seedValue(seed)
  if (!Number.isInteger(bootstrap) || (bootstrap !== 0 && (bootstrap < 100 || bootstrap > 10000)))
    throw new RangeError(
      tx('重抽样次数应为 0 或 100 至 10000', 'Use 0 or 100–10,000 bootstrap samples.'),
    )
}

export function* validity(
  data: readonly Observation[] | SemMoments,
  options: MeasurementOptions,
  model: SemModel,
  fit: SemFit,
  progress?: (message: string) => void,
): Plan<MeasurementValidity | undefined> {
  validateResampling(options)
  if (options.bootstrap && !Array.isArray(data))
    throw new RangeError(
      tx('重抽样需要原始记录', 'Bootstrap intervals require individual observations.'),
    )
  if (!fit.diagnostics.proper || !fit.diagnostics.identified) return
  const result = indices(options, fit)
  if (options.bootstrap && Array.isArray(data))
    yield* validityBootstrap(data, options, model, fit, result, progress)
  return result
}
