import { tx } from '../../locale.ts'
import { mean, sortedCopy } from '../base.ts'
import { z2p } from '../distribution/index.ts'
import { spread } from '../moments.ts'

// Approximations and coefficients from Juergen Gross & Uwe Ligges, nortest 1.0-4,
// lillie.test (GPL-2.0-or-later), https://cran.r-project.org/package=nortest
function probability(d: number, n: number) {
  // Dallal & Wilkinson (1986) rescale the distance for n > 100.
  const size = Math.min(n, 100)
  const scaled = d * (n / size) ** 0.49 * Math.sqrt(size + 2.78019)
  const logP =
    scaled * (2.99587 - 7.01256 * scaled) - 0.122119 + 0.974598 / Math.sqrt(size) + 1.67997 / size
  if (logP <= Math.log(0.1)) return Math.exp(logP)
  // Larger p-values use the adjusted statistic of Stephens (1974) and piecewise polynomials.
  const root = Math.sqrt(n)
  const z = d * (root - 0.01 + 0.85 / root)
  if (z <= 0.302) return 1
  if (z > 1.31) return 0
  const coeff =
    z <= 0.5
      ? [81.218052, -138.55152, 80.709644, -19.828315, 2.76773]
      : z <= 0.9
        ? [-32.355711, 94.029866, -97.490286, 40.662806, -4.901232]
        : [2.423045, -12.234627, 23.186922, -19.558097, 6.198765]
  return Math.min(
    1,
    Math.max(
      0,
      coeff.reduce((acc, c) => acc * z + c),
    ),
  )
}
function criticalDistance(alpha: number, n: number) {
  let lower = 0
  let upper = 1
  for (let i = 0; i < 48; i++) {
    const mid = (lower + upper) / 2
    if (probability(mid, n) < alpha) upper = mid
    else lower = mid
  }
  return (lower + upper) / 2
}

/**
 * Lilliefors test for normality with the mean and standard deviation estimated from the sample.
 *
 * Lilliefors 正态性检验，均值和标准差均由待检样本估计。
 */
export class OneSampleKSTest {
  /**
   * Significance level for rejecting normality.
   *
   * 拒绝正态性假设所用的显著性水平。
   */
  readonly alpha: number
  /**
   * Sample mean used to fit the normal distribution.
   *
   * 拟合正态分布所用的样本均值。
   */
  readonly mean: number
  /**
   * Sample standard deviation used to fit the normal distribution.
   *
   * 拟合正态分布所用的样本标准差。
   */
  readonly std: number
  /**
   * Sample size.
   *
   * 样本量。
   */
  readonly count: number
  /**
   * Largest absolute difference between the empirical and fitted normal distribution functions.
   *
   * 经验分布函数与拟合的正态分布函数之差的最大绝对值。
   */
  readonly d: number
  /**
   * Approximate p-value with the Lilliefors correction.
   *
   * 经 Lilliefors 校正的近似 p 值。
   */
  readonly p: number
  /**
   * Critical value of D at the chosen significance level.
   *
   * 给定显著性水平下 D 的临界值。
   */
  readonly decide: number
  /**
   * True if `p < alpha`.
   *
   * 当 `p < alpha` 时为真。
   */
  readonly rejected: boolean
  /**
   * Compare the empirical distribution with a normal distribution fitted to the same sample.
   *
   * 比较经验分布与同一样本拟合的正态分布。
   *
   * @param data - At least five finite observations with positive sample variance.
   *
   * 至少五个有限观测值，样本方差须为正。
   *
   * @param alpha - Significance level for the critical value of D, in (0, 1). Defaults to 0.05.
   *
   * 计算 D 的临界值所用的显著性水平，取值在 (0, 1) 内，默认为 0.05。
   */
  constructor(data: number[], alpha = 0.05) {
    const n = data.length
    if (n < 5)
      throw new Error(
        tx(
          '正态性检验每个样本至少需要五条有效记录',
          'Normality testing requires at least five valid observations per sample',
        ),
      )
    if (!(alpha > 0 && alpha < 1))
      throw new Error(
        tx(
          '显著性水平须大于 0 且小于 1',
          'The significance level must lie strictly between 0 and 1',
        ),
      )
    if (!data.every(Number.isFinite))
      throw new Error(tx('数据包含非有限数值', 'Data contain nonfinite values'))
    this.alpha = alpha
    this.count = n
    this.mean = mean(data)
    const { origin, offset, sd } = spread(data)
    this.std = sd
    if (!(this.std > 0) || !Number.isFinite(this.std))
      throw new Error(
        tx('样本缺少变异，无法检验正态性', 'Normality testing requires variation in the sample'),
      )
    let d = 0
    const sorted = sortedCopy(data)
    // At ties, only the two endpoints of the empirical CDF jump can maximize the distance.
    for (let i = 0; i < n;) {
      let j = i + 1
      while (j < n && sorted[j] === sorted[i]) j++
      const cdf = z2p((sorted[i] - origin - offset) / this.std)
      d = Math.max(d, j / n - cdf, cdf - i / n)
      i = j
    }
    this.d = d
    this.p = probability(d, n)
    this.decide = criticalDistance(alpha, n)
    this.rejected = this.p < alpha
  }
}
