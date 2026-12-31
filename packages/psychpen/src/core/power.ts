import { tx } from '../locale.ts'
import { noncentralPower } from './distribution/noncentral.ts'
import { p2t } from './distribution/t.ts'
import { z2p } from './distribution/z.ts'
import type { Checkpoint } from './qr.ts'

/**
 * Study design and inputs for calculating sample size, power or sensitivity.
 *
 * 计算样本量、检验力或灵敏度所需的研究设计和参数。
 */
export interface PowerOptions {
  /**
   * Independent, paired or one-sample t test, Pearson correlation, one-way ANOVA or multiple regression.
   *
   * 独立样本、配对样本或单样本 t 检验、Pearson 相关、单因素方差分析或多元回归。
   */
  kind: 'independent' | 'paired' | 'one' | 'correlation' | 'anova' | 'regression'
  /**
   * Solve for minimum sample size, achieved power or minimum detectable effect.
   *
   * 选择计算最小样本量、检验力或最小可检出效应量。
   */
  mode: 'size' | 'power' | 'sensitivity'
  /**
   * Significance level, strictly between 0 and 1.
   *
   * 显著性水平，须大于 0 且小于 1。
   */
  alpha: number
  /**
   * Required power for size or sensitivity calculations, greater than `alpha` and less than 1.
   *
   * 计算样本量或灵敏度时的目标检验力，须大于 `alpha` 且小于 1。
   */
  target?: number
  /**
   * Positive effect size for sample size or power calculations.
   * Use d for t tests, |r| for correlation, f for ANOVA and f² for regression.
   *
   * 计算样本量或检验力时，效应量取正值。t 检验用 d，相关分析用 |r|，方差分析用 f，回归分析用 f²。
   */
  effect?: number
  /**
   * Sample size for power or sensitivity calculations. Use the count per group for independent t tests and ANOVA.
   *
   * 计算检验力或灵敏度时的样本量。独立样本 t 检验和方差分析按每组人数填写。
   */
  number?: number
  /**
   * Number of equal-sized groups for one-way ANOVA, from 2 to 100.
   *
   * 单因素方差分析的组数，取 2 至 100，假定各组样本量相等。
   */
  groups?: number
  /**
   * Number of added predictors tested jointly in regression, from 1 to `predictors`.
   *
   * 回归中联合检验的新增预测变量数，取 1 至 `predictors`。
   */
  tested?: number
  /**
   * Total predictors in the full regression model, excluding the intercept, from 1 to 500.
   *
   * 完整回归模型中的预测变量总数，不含截距，取 1 至 500。
   */
  predictors?: number
  /**
   * Two-sided (default) or one-sided alternative for t tests and correlations.
   *
   * t 检验和相关检验的备择假设，默认双侧，也可选单侧。
   */
  alternative?: 'two' | 'one'
  /**
   * Expected attrition as a percentage from 0 (default) to under 100. Used only in size mode.
   *
   * 预计流失率，仅估算样本量时使用。按百分数填写，取值不低于 0（默认）且小于 100。
   */
  loss?: number
}

const integer = (v: number | undefined, min: number, max: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max

/**
 * Solve for sample size (`n`), power (`p`) or effect size (`e`).
 * For independent t tests and ANOVA, sample and recruitment counts are per group.
 *
 * 求解样本量（`n`）、检验力（`p`）或效应量（`e`）。
 * 独立样本 t 检验和方差分析的样本量与招募人数均按每组计算。
 *
 * @param v - Study design, significance level and known inputs for the selected calculation mode.
 *
 * 研究设计、显著性水平以及所选计算模式需要的已知量。
 * @param pause - Callback awaited before calculation and between search steps.
 *
 * 计算前及各次搜索之间调用的回调函数，执行完毕后继续计算。
 */
export async function calculatePower(v: PowerOptions, pause: Checkpoint) {
  const { kind, mode, alpha, target, number, effect, groups, tested, predictors } = v
  if (
    !(alpha > 0 && alpha < 1) ||
    (mode !== 'power' && !(typeof target === 'number' && target > alpha && target < 1))
  )
    throw new Error(tx('请确保 0 < α < 目标检验力 < 1', 'Use 0 < α < target power < 1'))
  if (mode !== 'size' && !integer(number, 2, 1e6))
    throw new Error(tx('请指定有效样本量', 'Enter a valid sample size'))
  if (
    mode !== 'sensitivity' &&
    !(
      typeof effect === 'number' &&
      effect > 0 &&
      effect <= (kind === 'correlation' ? 1 - 1e-12 : 100)
    )
  )
    throw new Error(
      tx(
        '效应量应为正数，相关强度须小于 1',
        'Use a positive effect size and a correlation magnitude below 1',
      ),
    )
  if (kind === 'anova' && !integer(groups, 2, 100))
    throw new Error(tx('请填写 2 至 100 的组数', 'Enter 2–100 groups'))
  if (
    kind === 'regression' &&
    (!integer(predictors, 1, 500) || !integer(tested, 1, predictors ?? 0))
  )
    throw new Error(
      tx(
        '新加入的预测变量数须介于 1 和完整模型的预测变量数之间',
        'The number of added predictors must be between 1 and the total number of predictors',
      ),
    )
  const loss = mode === 'size' ? (v.loss ?? 0) : 0
  if (!(loss >= 0 && loss < 100))
    throw new Error(
      tx('流失率应介于 0 和 100% 之间', 'Enter an attrition rate from 0% to under 100%'),
    )
  const ftest = kind === 'anova' || kind === 'regression'
  const twoSided = ftest || v.alternative !== 'one'

  const k = kind === 'independent' ? 2 : kind === 'anova' ? (groups ?? 2) : 1
  const min = kind === 'correlation' ? 4 : kind === 'regression' ? (predictors ?? 1) + 2 : 2
  const goal = target ?? 0.8
  let n = number ?? min,
    e = effect ?? 0.3
  function at(size: number) {
    if (kind === 'correlation') {
      // asinh(t / √df) equals atanh(r_crit) without rounding an extreme critical correlation to 1.
      const critical = Math.asinh(p2t(alpha, size - 2, twoSided) / Math.sqrt(size - 2))
      const scale = Math.sqrt(size - 3)
      return (r: number) => {
        if (r === 0) return alpha
        const mean = Math.atanh(r) + r / (2 * (size - 1))
        return z2p((mean - critical) * scale) + (twoSided ? z2p((-mean - critical) * scale) : 0)
      }
    }
    const regression = kind === 'regression'
    const df1 = regression ? (tested ?? 1) : k - 1
    const df2 = regression ? size - (predictors ?? 1) - 1 : k * (size - 1)
    const power = noncentralPower(alpha, ftest ? df1 : 1, df2, !twoSided)
    if (regression) return (f2: number) => power(size * f2)
    if (kind === 'anova') return (f: number) => power(k * size * f * f)
    return (d: number) => power((size * d * d) / k)
  }
  await pause()
  if (mode === 'size') {
    let lo = min - 1,
      hi = min
    while (at(hi)(e) < goal) {
      if (hi === 1e6)
        throw Error(
          tx(
            '所需样本量超过 100 万，请核对参数',
            'Required sample size exceeds one million. Check the settings',
          ),
        )
      lo = hi
      hi = Math.min(hi * 2, 1e6)
      await pause()
    }
    while (hi - lo > 1) {
      const mid = Math.floor((hi + lo) / 2)
      if (at(mid)(e) >= goal) hi = mid
      else lo = mid
      await pause()
    }
    n = hi
  }
  if (n < min)
    throw Error(
      kind === 'correlation'
        ? tx(
            'Pearson 相关检验力计算至少需要 4 对有效记录',
            'Power for Pearson correlation requires at least four complete pairs',
          )
        : tx(
            '回归样本量须至少比完整模型的预测变量数多 2',
            'The sample size must exceed the number of predictors in the full model by at least two',
          ),
    )
  const power = at(n)
  if (mode === 'sensitivity') {
    let lo = 0,
      hi = kind === 'correlation' ? 1 - 1e-12 : 0.1
    while (power(hi) < goal) {
      if (kind === 'correlation' || hi >= 1000)
        throw Error(
          tx(
            '无法在给定范围求解，请核对样本量和目标检验力',
            'No solution in the specified range. Check sample size and target power',
          ),
        )
      lo = hi
      hi *= 2
      await pause()
    }
    for (let i = 0; i < 60; i++) {
      const mid = (hi + lo) / 2
      if (mid === lo || mid === hi) break
      if (power(mid) >= goal) hi = mid
      else lo = mid
      await pause()
    }
    e = hi
  }
  const p = power(e)
  if (
    ![n, k, e, p].every(Number.isFinite) ||
    p < 0 ||
    p > 1.0000001 ||
    (mode !== 'power' && p + 1e-6 < (target ?? 0))
  )
    throw new Error(
      tx(
        '检验力计算未收敛，请核对参数',
        'Power calculation failed to converge. Check the settings',
      ),
    )
  const recruit = Math.ceil((n * 100) / (100 - loss))
  return { n, k, e, p, recruit, loss, ftest, twoSided }
}
