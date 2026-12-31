import { tx } from '../../locale.ts'
import { standardize } from '../base.ts'
import { LinearRegressionOne, LinearRegressionStandard } from '../regression/index.ts'
import { mediationBootstrap } from './bootstrap.ts'

/**
 * Linear mediation model with one mediator.
 *
 * 单一中介变量的线性中介模型。
 */
export class SimpleMediationModel {
  /**
   * Supply at least four complete observations in matching row order.
   *
   * 请按相同行序提供至少四条完整观测。
   *
   * @param x - Predictor.
   *
   * 自变量。
   *
   * @param m - Mediator.
   *
   * 中介变量。
   *
   * @param y - Outcome.
   *
   * 因变量。
   *
   * @throws `TypeError` if the column lengths differ.
   *
   * 各列长度不同时抛出 `TypeError`。
   */
  constructor(x: number[], m: number[], y: number[]) {
    const n = x.length
    if (m.length !== n || y.length !== n) {
      throw new TypeError('The length of x, m, and y must be equal')
    }
    if (n < 4)
      throw new Error(
        tx('中介模型至少需要四行有效数据', 'Mediation requires at least four valid observations'),
      )
    this.x = x
    this.m = m
    this.y = y
    const x2m = new LinearRegressionOne(x, m)
    const x2y = new LinearRegressionOne(x, y)
    const xm2y = new LinearRegressionStandard({ columns: [x, m] }, y)
    this.c = x2y.b1
    this.cT = x2y.t
    this.cP = x2y.p
    this.cPrime = xm2y.coefficients[1]
    this.cPrimeT = xm2y.tValues[1]
    this.cPrimeP = xm2y.pValues[1]
    this.a = x2m.b1
    this.aT = x2m.t
    this.aP = x2m.p
    this.b = xm2y.coefficients[2]
    this.bT = xm2y.tValues[2]
    this.bP = xm2y.pValues[2]
    this.ab = this.a * this.b
  }
  /**
   * Estimate percentile confidence intervals by resampling rows.
   *
   * 按行重抽样，用百分位法估计置信区间。
   *
   * @param times - Required number of valid resamples.
   *
   * 所需的有效重抽样次数。
   *
   * @param alpha - Total probability in both tails, strictly between 0 and 1.
   *
   * 两侧尾部概率之和，须大于 0 且小于 1。
   *
   * @param random - Generator of uniform draws in `[0, 1)`.
   *
   * 生成 `[0, 1)` 上均匀随机数的函数。
   *
   * @returns Lower and upper bounds for a, b, c, c′ and ab.
   *
   * 路径系数 a、b、c、c′ 和间接效应 ab 的区间上下限。
   *
   * @throws If fewer than `times` samples are estimable in `3 * times` attempts.
   *
   * 在 `3 * times` 次尝试中可估计的样本不足 `times` 个时抛出错误。
   */
  bootstrap(
    times = 5000,
    alpha = 0.05,
    random: () => number = Math.random,
  ): {
    /**
     * Interval for the slope of M on X.
     *
     * M 对 X 的回归斜率的置信区间。
     */
    a: [number, number]
    /**
     * Interval for the slope of Y on M adjusted for X.
     *
     * 控制 X 后 Y 对 M 的回归斜率的置信区间。
     */
    b: [number, number]
    /**
     * Interval for the total effect.
     *
     * 总效应的置信区间。
     */
    c: [number, number]
    /**
     * Interval for the direct effect.
     *
     * 直接效应的置信区间。
     */
    cPrime: [number, number]
    /**
     * Interval for the indirect effect.
     *
     * 间接效应的置信区间。
     */
    ab: [number, number]
  } {
    return mediationBootstrap(this.x, this.m, this.y, times, alpha, random)
  }
  /**
   * Indirect effect measures. Ratios are undefined when the denominator is zero.
   *
   * 间接效应量。分母为零时，相应的比值无定义。
   */
  get effectSize(): {
    /**
     * Ratio of the indirect effect to the total effect (ab / c).
     *
     * 间接效应与总效应之比（ab / c）。
     */
    PM: number
    /**
     * Ratio of the indirect effect to the direct effect (ab / c′).
     *
     * 间接效应与直接效应之比（ab / c′）。
     */
    RM: number
    /**
     * Squared indirect effect (ab)².
     *
     * 间接效应的平方 (ab)²。
     */
    v2: number
    /**
     * Refit the model on standardized columns and return the indirect effect.
     *
     * 将各列标准化后重新拟合模型，返回标准化间接效应。
     */
    standarizedAB: () => number
  } {
    return {
      PM: this.ab / this.c,
      RM: this.ab / this.cPrime,
      v2: this.a ** 2 * this.b ** 2,
      standarizedAB: () => {
        const x = standardize(this.x)
        const m = standardize(this.m)
        const y = standardize(this.y)
        const smm = new SimpleMediationModel(x, m, y)
        return smm.ab
      },
    }
  }
  /**
   * Indirect effect via M (ab).
   *
   * 经 M 传递的间接效应（ab）。
   */
  ab: number
  /**
   * Total effect of X on Y.
   *
   * X 对 Y 的总效应。
   */
  c: number
  /**
   * t statistic for the total effect.
   *
   * 总效应的 t 统计量。
   */
  cT: number
  /**
   * Two-sided p-value for the total effect.
   *
   * 总效应的双侧 p 值。
   */
  cP: number
  /**
   * t statistic for the direct effect.
   *
   * 直接效应的 t 统计量。
   */
  cPrimeT: number
  /**
   * Two-sided p-value for the direct effect.
   *
   * 直接效应的双侧 p 值。
   */
  cPrimeP: number
  /**
   * Direct effect of X on Y adjusted for M.
   *
   * 控制 M 后 X 对 Y 的直接效应。
   */
  cPrime: number
  /**
   * t statistic for path a.
   *
   * 路径 a 的 t 统计量。
   */
  aT: number
  /**
   * Two-sided p-value for path a.
   *
   * 路径 a 的双侧 p 值。
   */
  aP: number
  /**
   * Slope of M on X.
   *
   * M 对 X 的回归斜率。
   */
  a: number
  /**
   * t statistic for path b.
   *
   * 路径 b 的 t 统计量。
   */
  bT: number
  /**
   * Two-sided p-value for path b.
   *
   * 路径 b 的双侧 p 值。
   */
  bP: number
  /**
   * Slope of Y on M adjusted for X.
   *
   * 控制 X 后 Y 对 M 的回归斜率。
   */
  b: number
  /**
   * Predictor values.
   *
   * 自变量观测值。
   */
  x: number[]
  /**
   * Mediator values.
   *
   * 中介变量观测值。
   */
  m: number[]
  /**
   * Outcome values.
   *
   * 因变量观测值。
   */
  y: number[]
}
