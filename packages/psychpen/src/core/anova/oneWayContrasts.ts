import { tx } from '../../locale.ts'
import type { SummarySample } from '../../summary.ts'
import { countTotal, vector } from '../../validation.ts'
import { sum } from '../base.ts'
import { dunnett } from '../distribution/dunnett.ts'
import { p2t, t2p } from '../distribution/t.ts'
import { meanOffset } from '../moments.ts'
import { dot } from './contrasts.ts'
import type { OneWayAnova } from './one.ts'

/**
 * Contrasts in group order. Only Dunnett comparisons adjust for multiplicity.
 *
 * 按组别顺序指定对比。仅 Dunnett 比较校正多重检验。
 */
export type OneWayContrastOptions = {
  /**
   * Confidence level strictly between 0 and 1. Defaults to 0.95.
   *
   * 置信水平，须大于 0 且小于 1。默认为 0.95。
   */
  confidence?: number
} & (
  | {
      /**
       * Use planned contrasts or additionally require pairwise orthogonality under the observed group sizes.
       *
       * 进行计划比较，或进一步要求各对比在当前组样本量下两两正交。
       */
      type: 'planned' | 'orthogonal'
      /**
       * One nonzero row per contrast, with one finite coefficient per group. Each row must sum to zero.
       *
       * 每行对应一个对比，每组一个有限系数。每行系数之和须为零，且不能全为零。
       */
      coefficients: number[][]
    }
  | {
      /**
       * Fit orthogonal polynomial trends weighted by group size.
       *
       * 按各组样本量加权，拟合正交多项式趋势。
       */
      type: 'polynomial'
      /**
       * Include orders from one through this degree. Defaults to the number of groups minus one, the maximum.
       *
       * 从线性趋势检验到指定的最高阶次。默认为组数减一，即可检验的最高阶次。
       */
      degree?: number
      /**
       * One distinct finite score per group. Defaults to 1, 2, … in group order.
       *
       * 每组一个互不相同的有限分数。默认按组别顺序取 1、2、…。
       */
      scores?: number[]
    }
  | {
      /**
       * Compare every other group against a shared control using two-sided Dunnett tests.
       *
       * 用双侧 Dunnett 检验将其余各组与同一对照组比较。
       */
      type: 'dunnett'
      /**
       * Zero-based index of the group whose mean is subtracted.
       *
       * 对照组索引，从 0 开始。各组均值减去该组均值。
       */
      control: number
    }
)

/**
 * A contrast estimate and its two-sided test against zero.
 *
 * 对比估计值及其与零比较的双侧检验。
 */
export interface OneWayContrastRow {
  /**
   * Coefficients applied to the group means. Polynomial coefficients have unit Euclidean norm.
   *
   * 各组均值的对比系数。多项式对比系数的平方和为 1。
   */
  coefficients: number[]
  /**
   * Weighted sum of group means.
   *
   * 各组均值的加权和。
   */
  estimate: number
  /**
   * Standard error based on the pooled within-group mean square.
   *
   * 基于合并组内均方的标准误。
   */
  se: number
  /**
   * Signed estimate divided by its standard error.
   *
   * 带符号的估计值除以标准误。
   */
  t: number
  /**
   * Two-sided p-value, adjusted across the family for Dunnett comparisons only.
   *
   * 双侧 p 值，仅 Dunnett 比较在整个比较族内校正。
   */
  p: number
  /**
   * Lower confidence limit.
   *
   * 置信下限。
   */
  lower: number
  /**
   * Upper confidence limit.
   *
   * 置信上限。
   */
  upper: number
}

/**
 * Contrasts sharing the residual variance of a one-way ANOVA.
 *
 * 使用同一单因素方差分析残差方差的对比结果。
 */
export interface OneWayContrastResult {
  /**
   * Residual degrees of freedom.
   *
   * 残差自由度。
   */
  df: number
  /**
   * Pooled within-group mean square.
   *
   * 合并组内均方。
   */
  mse: number
  /**
   * Positive critical value multiplying the standard error for each interval.
   *
   * 各区间半宽等于此正临界值乘以标准误。
   */
  critical: number
  /**
   * Simultaneous confidence level for Dunnett, pointwise level otherwise.
   *
   * Dunnett 比较的同时置信水平，或其他对比的单项置信水平。
   */
  confidence: number
  /**
   * Results in supplied order, increasing degree or group order excluding the control.
   *
   * 依输入顺序、多项式升阶顺序或去除对照组后的组别顺序排列。
   */
  rows: OneWayContrastRow[]
}

function normalize(values: number[]) {
  const norm = Math.hypot(...values)
  if (!(norm > 0 && Number.isFinite(norm)))
    throw new RangeError(
      tx(
        '对比系数不能全为零或超出数值范围',
        'Contrast coefficients cannot all be zero or exceed the numeric range',
      ),
    )
  return values.map((v) => v / norm)
}

function trends(n: number[], degree = n.length - 1, scores = n.map((_, i) => i + 1)) {
  if (!Number.isInteger(degree) || degree < 1 || degree >= n.length)
    throw new RangeError(
      tx(
        '多项式阶次须介于 1 和组数减一之间',
        'Degree must be an integer from 1 to the group count minus one',
      ),
    )
  if (!Array.isArray(scores) || scores.length !== n.length || new Set(scores).size !== n.length)
    throw new RangeError(tx('各组须指定不同的水平分数', 'Specify a distinct score for each group'))
  vector(scores)
  const shifted = scores.map((v) => v - scores[0])
  const scale = Math.max(...shifted.map(Math.abs))
  const x = shifted.map((v) => v / scale)
  const root = n.map(Math.sqrt)
  const basis = [normalize(root)]
  const rows: number[][] = []
  for (let d = 1; d <= degree; d++) {
    // Multiply the previous polynomial by x rather than forming high powers. Work
    // in sqrt(n)-scaled coordinates and reorthogonalize to remove accumulated drift.
    const next = basis[d - 1].map((v, i) => v * x[i])
    for (let pass = 0; pass < 2; pass++) {
      for (const prior of basis) {
        const projection = dot(next, prior)
        for (let i = 0; i < n.length; i++) next[i] -= projection * prior[i]
      }
    }
    if (!(Math.hypot(...next) > 64 * Number.EPSILON))
      throw new RangeError(
        tx(
          '分数间距过小，无法稳定估计该阶趋势',
          'Score spacing is too small to estimate this degree reliably',
        ),
      )
    const polynomial = normalize(next)
    basis.push(polynomial)
    rows.push(normalize(polynomial.map((v, i) => v * root[i])))
  }
  return rows
}

function planned(n: number[], rows: number[][], orthogonal: boolean) {
  if (!Array.isArray(rows) || !rows.length)
    throw new RangeError(tx('请提供至少一个对比', 'Specify at least one contrast'))
  if (orthogonal && rows.length >= n.length)
    throw new RangeError(
      tx(
        '正交对比数不能超过组数减一',
        'The number of orthogonal contrasts must be less than the number of groups',
      ),
    )
  const prior: number[][] = []
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== n.length)
      throw new RangeError(tx('每组须有一个对比系数', 'Specify one coefficient per group'))
    vector(row)
    const scaled = normalize(row)
    if (Math.abs(sum(scaled)) > 1e-12)
      throw new RangeError(tx('每行对比系数之和须为零', 'Each contrast must sum to zero'))
    if (orthogonal) {
      const weighted = normalize(scaled.map((v, i) => v / Math.sqrt(n[i])))
      if (prior.some((other) => Math.abs(dot(weighted, other)) > 1e-12))
        throw new RangeError(
          tx(
            '按各组样本量加权后，对比未两两正交',
            'Contrasts must be pairwise orthogonal for the observed group sizes',
          ),
        )
      prior.push(weighted)
    }
  }
  return rows.map((row) => row.slice())
}

function data(groups: SummarySample[] | OneWayAnova) {
  if (!Array.isArray(groups)) {
    return {
      n: groups.groupsCount,
      origins: groups.values.map((sample) => sample[0]),
      offsets: groups.values.map(meanOffset),
      df: groups.dfW,
      mse: groups.MSw,
    }
  }
  const n = groups.map((g) => g.n)
  const df = countTotal(n) - groups.length
  if (groups.some((g) => g.n < 2 || !Number.isFinite(g.mean) || !Number.isFinite(g.sd) || g.sd < 0))
    throw new RangeError(
      tx(
        '每组至少需要两个观测值，均值须有限，标准差须有限且非负',
        'Each group needs at least two observations, a finite mean and a finite nonnegative SD',
      ),
    )
  const mse = sum(groups.map((g) => ((g.n - 1) / df) * g.sd * g.sd))
  return { n, origins: groups.map((g) => g.mean), offsets: n.map(() => 0), df, mse }
}

/**
 * Test contrasts of independent group means assuming equal population variances.
 * Orthogonal contrasts require Σ cᵢdᵢ/nᵢ = 0 for each pair. Polynomial coefficients
 * are proportional to group size times the orthogonal polynomial at each score.
 * Dunnett uses the distribution of the maximum absolute t to control the familywise error rate.
 *
 * 在总体方差相等的假设下检验独立组均值的对比。正交对比要求任意两个对比满足 Σ cᵢdᵢ/nᵢ = 0。
 * 多项式对比系数与各组样本量乘以相应分数处的正交多项式值成正比。
 * Dunnett 比较用最大绝对 t 值的分布控制家族错误率。
 *
 * @param groups - A fitted one-way ANOVA or 2 to 141 independent group summaries. Use the model's
 * sorted group order or the order of the supplied summaries for all options.
 *
 * 单因素方差分析模型或 2 至 141 个独立组的汇总统计量。所有选项均按模型中排序后的组别顺序或汇总数据的输入顺序指定。
 *
 * @param options - Contrast specification and optional confidence level.
 *
 * 对比设定及可选的置信水平。
 *
 * @returns Two-sided tests with simultaneous intervals for Dunnett or unadjusted intervals otherwise.
 *
 * 双侧检验及置信区间。Dunnett 比较给出同时置信区间，其他对比给出未校正区间。
 *
 * @throws For invalid summaries, zero pooled variance, invalid contrasts or numerical failure.
 *
 * 汇总数据或对比设定无效、合并方差为零或数值计算失败时抛出错误。
 */
export function oneWayContrasts(
  groups: SummarySample[] | OneWayAnova,
  options: OneWayContrastOptions,
): OneWayContrastResult {
  const k = Array.isArray(groups) ? groups.length : groups.k
  if (k < 2 || k > 141)
    throw new RangeError(tx('对比需要 2 至 141 组', 'Contrasts require 2 to 141 groups'))
  const { confidence = 0.95 } = options
  if (!(Number.isFinite(confidence) && confidence > 0 && confidence < 1 && 1 - confidence < 1))
    throw new RangeError(
      tx('置信水平须在 0 和 1 之间', 'The confidence level must lie strictly between 0 and 1'),
    )
  const { n, origins, offsets, df, mse } = data(groups)
  if (!(mse > 0 && Number.isFinite(mse)))
    throw new RangeError(
      tx('合并组内方差须有限且大于零', 'Pooled within-group variance must be finite and positive'),
    )
  const alpha = 1 - confidence
  let contrasts: number[][]
  let inference
  if (options.type === 'dunnett') {
    const { control } = options
    if (!Number.isInteger(control) || control < 0 || control >= k)
      throw new RangeError(tx('请选择有效的对照组', 'Select a valid control group'))
    contrasts = n.flatMap((_, i) =>
      i === control ? [] : [n.map((_group, j) => Number(i === j) - Number(control === j))],
    )
    inference = dunnett(n, control, df, confidence)
  } else {
    if (options.type === 'polynomial') contrasts = trends(n, options.degree, options.scores)
    else if (options.type === 'planned' || options.type === 'orthogonal')
      contrasts = planned(n, options.coefficients, options.type === 'orthogonal')
    else throw new RangeError(tx('未知的对比方法', 'Unknown contrast method'))
    inference = { critical: p2t(alpha, df), p: (t: number) => t2p(t, df) }
  }
  const { critical, p } = inference
  const rows = contrasts.map((coefficients) => {
    // Center on a participating group, so an unrelated extreme mean cannot erase small differences.
    const anchor = coefficients.findIndex((v) => v !== 0)
    const estimate = sum(
      coefficients.map((v, i) =>
        v === 0 ? 0 : v * (origins[i] - origins[anchor] + (offsets[i] - offsets[anchor])),
      ),
    )
    const se = Math.sqrt(mse) * Math.hypot(...coefficients.map((v, i) => v / Math.sqrt(n[i])))
    const t = estimate / se
    const width = critical * se
    const row = {
      coefficients,
      estimate,
      se,
      t,
      p: p(t),
      lower: estimate - width,
      upper: estimate + width,
    }
    if (!(se > 0) || ![row.p, t, row.lower, row.upper].every(Number.isFinite))
      throw new RangeError(
        tx(
          '对比结果超出数值范围，请调整单位',
          'Contrast results are outside the numeric range. Rescale the data.',
        ),
      )
    return row
  })
  return { df, mse, confidence, critical, rows }
}
