/**
 * Estimate standardized mean differences, explained variance and correlation with confidence intervals.
 *
 * 估计标准化均值差、解释方差比例、相关系数及其置信区间。
 *
 * @module effects
 */

import { p2z } from './core/distribution/z.ts'
import { effectLimits, hedgesCorrection } from './core/effectLimits.ts'
import { tx } from './locale.ts'
import { checkAlpha, choice, invalidValue } from './validation.ts'

/**
 * Summary statistics for one design, or an effect to convert between compatible scales.
 *
 * 指定一种研究设计的汇总统计量，或需要换算的效应量。
 */
export type EffectSizeOptions = {
  /**
   * Two-sided significance level in (0, 1), default 0.05.
   *
   * 双侧显著性水平，取值在 0 与 1 之间，默认为 0.05。
   */
  alpha?: number
} & (
  | {
      /**
       * One sample or paired observations.
       *
       * 单样本或配对样本。
       */
      kind: 'one' | 'paired'
      /**
       * Sample mean minus reference, or mean within-pair difference minus the hypothesized difference.
       *
       * 样本均值减去参照值，或配对差值的均值减去假设差值。
       */
      difference: number
      /**
       * Positive sample SD, computed on the differences for paired observations.
       *
       * 样本标准差，须为正数。配对样本用配对差值的标准差。
       */
      sd: number
      /**
       * Number of observations or complete pairs, at least two.
       *
       * 观测数或完整配对数，至少为 2。
       */
      n: number
    }
  | {
      /**
       * Two independent groups, with B as control.
       *
       * 两个独立组，B 组为对照组。
       */
      kind: 'independent'
      /**
       * Mean A minus mean B, relative to the hypothesized difference.
       *
       * A 组均值减去 B 组均值，再减去假设差值。
       */
      difference: number
      /**
       * Nonnegative sample SD of group A.
       *
       * A 组样本标准差，须非负。
       */
      sdA: number
      /**
       * Nonnegative control SD. Zero precludes Glass’s Δ.
       *
       * 对照组样本标准差，须非负。为零时无法计算 Glass Δ。
       */
      sdB: number
      /**
       * Group A size, at least two.
       *
       * A 组人数，至少为 2。
       */
      nA: number
      /**
       * Control group size, at least two.
       *
       * 对照组人数，至少为 2。
       */
      nB: number
    }
  | {
      /**
       * Between-subjects fixed-effects ANOVA or fixed-design regression with an intercept.
       *
       * 被试间固定效应方差分析，或含截距的固定设计回归。
       */
      kind: 'anova' | 'regression'
      /**
       * Nonnegative ordinary F statistic for the term or model.
       *
       * 效应项或模型的普通 F 统计量，须非负。
       */
      fStatistic: number
      /**
       * Positive integer numerator degrees of freedom.
       *
       * 分子自由度，须为正整数。
       */
      df1: number
      /**
       * Positive integer residual degrees of freedom.
       *
       * 残差自由度，须为正整数。
       */
      df2: number
      /**
       * Total sample size, at least df1 + df2 + 1.
       *
       * 总样本量，不小于 df1 + df2 + 1。
       */
      n: number
    }
  | {
      /**
       * Pearson correlation with a Fisher interval for at least four pairs and |r| below one.
       *
       * Pearson 相关。至少四对且 |r| 小于 1 时给出 Fisher 区间。
       */
      kind: 'correlation'
      /**
       * Sample correlation in [−1, 1].
       *
       * 样本相关系数，范围为 [−1, 1]。
       */
      r: number
      /**
       * Complete pairs, at least three.
       *
       * 完整配对数，至少为 3。
       */
      n: number
    }
  | {
      /**
       * Algebraic conversion without an interval.
       *
       * 代数换算，不估计区间。
       */
      kind: 'convert'
      /**
       * Pooled d or point-biserial r (A coded 1), or η², f or f² for the same effect and error term.
       *
       * 用合并标准差计算的 d、点二列相关 r（A 组编码为 1），或同一效应和误差项对应的 η²、f 或 f²。
       */
      from: 'd' | 'r' | 'eta2' | 'f' | 'f2'
      /**
       * Finite effect. Require |r| below one, η² in [0, 1), and nonnegative f or f².
       *
       * 有限效应量。|r| 须小于 1，η² 在 [0, 1) 内，f 和 f² 须非负。
       */
      value: number
      /**
       * Group A size, required for d or r and at least two.
       *
       * A 组人数，换算 d 或 r 时必填，至少为 2。
       */
      nA?: number
      /**
       * Group B size, required for d or r and at least two.
       *
       * B 组人数，换算 d 或 r 时必填，至少为 2。
       */
      nB?: number
    }
)

/**
 * One estimate and its population interval when available.
 *
 * 单项效应量估计及可用的总体参数区间。
 */
export interface EffectEstimate {
  /**
   * Effect scale. The paired standardized difference uses the SD of the differences (dz).
   *
   * 效应量指标。配对样本以差值的标准差为分母（dz）。
   */
  measure: 'd' | 'dz' | 'g' | 'glass' | 'eta2' | 'partialEta2' | 'omega2' | 'f' | 'f2' | 'r'
  /**
   * Point estimate. Negative bias-corrected ω² values are retained.
   *
   * 点估计。保留偏差校正后为负的 ω²。
   */
  value: number
  /**
   * Two-sided population limits in ascending order. Absent for conversions, undefined intervals or unresolved limits.
   *
   * 总体参数的双侧置信区间，按下限、上限排列。换算、区间无定义或无法求解时省略。
   */
  ci?: [number, number]
  /**
   * Noncentral t or F inversion, large-sample normal or Fisher approximation, or no interval.
   *
   * 非中心 t 或 F 分布反演、大样本正态近似、Fisher 近似，或无区间。
   */
  method: 'noncentralT' | 'noncentralF' | 'normal' | 'fisher' | 'none'
}

function estimate(
  measure: EffectEstimate['measure'],
  value: number,
  method: EffectEstimate['method'] = 'none',
  ci?: [number, number],
): EffectEstimate {
  if (!Number.isFinite(value))
    throw new RangeError(tx('效应量超出可计算范围', 'The effect is outside the numerical range'))
  return ci && ci.every(Number.isFinite)
    ? { measure, value, ci, method }
    : { measure, value, method: 'none' }
}

function size(n: number | undefined, min = 2): asserts n is number {
  if (n === undefined || !Number.isSafeInteger(n) || n < min)
    throw new RangeError(
      tx('样本量须为不小于 {0} 的整数', 'Sample size must be an integer of at least {0}', min),
    )
}

function convert({ from, value, nA, nB }: Extract<EffectSizeOptions, { kind: 'convert' }>) {
  choice(from, ['d', 'r', 'eta2', 'f', 'f2'])
  if (!Number.isFinite(value)) invalidValue()
  if (from === 'd' || from === 'r') {
    size(nA)
    size(nB)
    size(nA + nB)
    if (from === 'r' && Math.abs(value) >= 1)
      throw new RangeError(tx('换算 d 要求 |r| 小于 1', 'Converting to d requires |r| below one'))
    const df = nA + nB - 2
    const scale = Math.sqrt(df * (1 / nA + 1 / nB))
    const d = from === 'd' ? value : (value * scale) / Math.sqrt((1 - value) * (1 + value))
    const r = from === 'r' ? value : value / Math.hypot(value, scale)
    return [estimate('d', d), estimate('g', d * hedgesCorrection(df)), estimate('r', r)]
  }
  if (value < 0 || (from === 'eta2' && value >= 1))
    throw new RangeError(
      tx('η² 须在 [0, 1) 内，f 和 f² 须非负', 'Use η² in [0, 1) and nonnegative f and f²'),
    )
  const f2 = from === 'eta2' ? value / (1 - value) : from === 'f' ? value * value : value
  return [
    estimate('eta2', from === 'eta2' ? value : f2 / (1 + f2)),
    estimate('f', from === 'f' ? value : Math.sqrt(f2)),
    estimate('f2', f2),
  ]
}

function model(
  { kind, fStatistic, df1, df2, n }: Extract<EffectSizeOptions, { kind: 'anova' | 'regression' }>,
  alpha: number,
) {
  if (!Number.isSafeInteger(df1) || df1 < 1 || !Number.isSafeInteger(df2) || df2 < 1)
    throw new RangeError(tx('自由度须为正整数', 'Degrees of freedom must be positive integers'))
  size(n, df1 + df2 + 1)
  if (!Number.isFinite(fStatistic) || fStatistic < 0)
    throw new RangeError(
      tx('F 统计量须为非负有限数值', 'The F statistic must be finite and nonnegative'),
    )
  const f2 = fStatistic * (df1 / df2)
  const limits = effectLimits(fStatistic, df1, df2, alpha)
  function interval(transform: (lambda: number) => number): [number, number] | undefined {
    if (limits) return [transform(limits[0]), transform(limits[1])]
  }
  if (kind === 'regression')
    return [
      estimate(
        'f2',
        f2,
        'noncentralF',
        interval((lambda) => lambda / n),
      ),
    ]
  const eta = f2 / (1 + f2)
  const ci = interval((lambda) => lambda / (lambda + n))
  const results: EffectEstimate[] = []
  if (df1 + df2 + 1 === n) {
    const omega = ((fStatistic - 1) * (df1 / df2)) / (f2 + 1 + 1 / df2)
    results.push(
      estimate('eta2', eta, 'noncentralF', ci),
      estimate('omega2', omega, 'noncentralF', ci),
    )
  }
  results.push(
    estimate('partialEta2', eta, 'noncentralF', ci),
    estimate(
      'f',
      Math.sqrt(f2),
      'noncentralF',
      interval((lambda) => Math.sqrt(lambda / n)),
    ),
  )
  return results
}

/**
 * Estimate effects from summary statistics, or convert an existing sample effect.
 * For normal samples, d and the bias-corrected g estimate the same standardized difference and share
 * a noncentral t interval. Two independent groups require equal population variances for that interval.
 * The correction multiplies d by Γ(ν/2) / [√(ν/2) Γ((ν−1)/2)] for ν residual degrees of freedom.
 * Glass’s Δ uses the control SD and a large-sample normal interval allowing unequal variances.
 * Its delta-method variance is (sdA/sdB)²/nA + 1/nB + Δ²/[2(nB−1)].
 * Fixed-design F intervals transform the noncentrality λ to f² = λ/N or to λ/(λ + N) for the variance
 * fraction. If the tested term accounts for all model degrees of freedom, η² and ω² estimate that same fraction.
 *
 * 根据汇总统计量估计效应量，或换算已有的样本效应量。
 * 正态样本的 d 与偏差校正后的 g 估计同一总体标准化均值差，共用非中心 t 区间。独立两组的该区间要求总体方差相等。
 * 以 ν 表示残差自由度，校正时将 d 乘以 Γ(ν/2) / [√(ν/2) Γ((ν−1)/2)]。
 * Glass Δ 使用对照组标准差，区间采用允许方差不等的大样本正态近似。
 * Delta 法估计的方差为 (sdA/sdB)²/nA + 1/nB + Δ²/[2(nB−1)]。
 * 固定设计的 F 区间将非中心参数 λ 换算为 f² = λ/N，或换算为解释方差比例 λ/(λ + N)。
 * 若检验项占全部模型自由度，η² 与 ω² 估计同一总体比例。
 *
 * @param options - Design-specific summaries or a conversion. Use sample SDs with denominator n − 1.
 *
 * 指定设计的汇总统计量或换算参数。样本标准差按 n − 1 作分母计算。
 *
 * @returns Estimates for the selected design. Omit g at one residual degree of freedom and Glass’s Δ
 * for zero control SD. Intervals are omitted if F is too small to yield a nonnegative upper limit,
 * or if inversion fails within |δ| ≤ 4096 for t or √λ ≤ 4096 for F.
 *
 * 返回所选设计的效应量估计。残差自由度为 1 时省略 g，对照组标准差为零时省略 Glass Δ。
 * 若 F 过小而不存在非负上限，或在 t 的 |δ| ≤ 4096 或 F 的 √λ ≤ 4096 范围内无法反演，则省略区间。
 *
 * @throws For invalid counts, degrees of freedom, ranges or a zero standardizing SD.
 *
 * 样本量、自由度或取值范围无效，或用于标准化的标准差为零时抛出错误。
 */
export function effectSize(options: EffectSizeOptions): EffectEstimate[] {
  const { kind, alpha = 0.05 } = options
  choice(kind, ['one', 'paired', 'independent', 'anova', 'regression', 'correlation', 'convert'])
  if (!Number.isFinite(alpha)) invalidValue()
  checkAlpha(alpha)
  if (kind === 'convert') return convert(options)
  switch (kind) {
    case 'anova':
    case 'regression':
      return model(options, alpha)
  }
  const critical = -p2z(alpha / 2)
  if (kind === 'correlation') {
    const { r, n } = options
    size(n, 3)
    if (!Number.isFinite(r) || Math.abs(r) > 1)
      throw new RangeError(
        tx('相关系数须在 −1 与 1 之间', 'The correlation must be between −1 and 1'),
      )
    if (n === 3 || Math.abs(r) === 1) return [estimate('r', r)]
    const z = Math.atanh(r),
      width = critical / Math.sqrt(n - 3)
    return [estimate('r', r, 'fisher', [Math.tanh(z - width), Math.tanh(z + width)])]
  }
  let sd, df, scale
  if (kind === 'independent') {
    const { nA, nB, sdA, sdB } = options
    size(nA)
    size(nB)
    size(nA + nB)
    if (!Number.isFinite(sdA) || !Number.isFinite(sdB) || sdA < 0 || sdB < 0)
      throw new RangeError(
        tx('两组标准差须为非负有限数值', 'Both SDs must be finite and nonnegative'),
      )
    df = nA + nB - 2
    sd =
      sdA === sdB ? sdA : Math.hypot(sdA * Math.sqrt((nA - 1) / df), sdB * Math.sqrt((nB - 1) / df))
    scale = Math.sqrt(1 / nA + 1 / nB)
  } else {
    size(options.n)
    df = options.n - 1
    sd = options.sd
    scale = 1 / Math.sqrt(options.n)
  }
  if (!Number.isFinite(options.difference)) invalidValue()
  if (!Number.isFinite(sd) || sd <= 0)
    throw new RangeError(tx('用于标准化的标准差须大于零', 'The standardizing SD must be positive'))
  const d = options.difference / sd
  const limits = effectLimits(d / scale, undefined, df, alpha)
  const ci: [number, number] | undefined = limits && [limits[0] * scale, limits[1] * scale]
  const results = [estimate(kind === 'paired' ? 'dz' : 'd', d, 'noncentralT', ci)]
  if (df > 1) results.push(estimate('g', d * hedgesCorrection(df), 'noncentralT', ci))
  if (kind === 'independent' && options.sdB > 0) {
    const { sdA, sdB, nA, nB } = options
    const glass = options.difference / sdB
    const width =
      critical *
      Math.hypot(sdA / sdB / Math.sqrt(nA), 1 / Math.sqrt(nB), glass / Math.sqrt(2 * (nB - 1)))
    results.push(estimate('glass', glass, 'normal', [glass - width, glass + width]))
  }
  return results
}
