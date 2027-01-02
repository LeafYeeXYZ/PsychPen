import { tx } from '../locale.ts'
import { choice, invalidValue } from '../validation.ts'
import { p2c } from './distribution/c.ts'
import { noncentralPower } from './distribution/noncentral.ts'
import { quadrature } from './distribution/range.ts'
import { p2t, t2p } from './distribution/t.ts'
import { betaWeight, deviance, gammaWeight } from './distribution/utils.ts'
import { p2z, z2p } from './distribution/z.ts'

/**
 * Design shared by a t-test's rejection region and power calculation.
 *
 * 确定 t 检验的拒绝域和检验力所用的设计。
 */
export interface TTestDesign {
  /**
   * One sample, paired differences or two independent groups of equal size with common variance.
   *
   * 单样本、配对差值或等人数且等方差的两独立样本。
   */
  kind: 'one' | 'paired' | 'independent'
  /**
   * Sample size, number of pairs or size per independent group, from 2 to 1,000,000.
   *
   * 样本量、配对数或独立样本的每组人数，取 2 至 1,000,000 的整数。
   */
  number: number
  /**
   * Standardized mean difference d from 0 to 100. For paired data use the SD of differences.
   * Zero reproduces the null distribution.
   *
   * 标准化均值差 d，范围 0 至 100。配对数据用差值的标准差进行标准化。取 0 时得到零假设分布。
   */
  effect: number
  /**
   * Significance level from 0.000001 to 0.999999.
   *
   * 显著性水平，范围 0.000001 至 0.999999。
   */
  alpha: number
  /**
   * Two equal tails or one upper tail in the prespecified direction.
   *
   * 等尾双侧，或按预设方向取右尾。
   */
  alternative: 'two' | 'one'
}

function parameters({ kind, number, effect, alpha, alternative }: TTestDesign) {
  choice(kind, ['one', 'paired', 'independent'])
  choice(alternative, ['two', 'one'])
  if (!Number.isInteger(number) || number < 2 || number > 1e6)
    throw new RangeError(
      tx('样本量须为 2 至 100 万的整数', 'Use an integer sample size from 2 to 1,000,000.'),
    )
  if (!Number.isFinite(effect) || effect < 0 || effect > 100)
    throw new RangeError(tx('效应量须在 0 至 100 之间', 'Use an effect size from 0 to 100.'))
  if (!Number.isFinite(alpha) || alpha < 1e-6 || alpha > 0.999999)
    throw new RangeError(tx('α 须在 0.000001 至 0.999999 之间', 'Use α from 0.000001 to 0.999999.'))
  const k = kind === 'independent' ? 2 : 1
  const df = k * (number - 1)
  const two = alternative === 'two'
  return { df, two, critical: p2t(alpha, df, two), lambda: (number * effect * effect) / k }
}

const { nodes, weights } = quadrature(16)

function integrate(start: number, end: number, fn: (x: number) => number) {
  const parts = Math.ceil((end - start) / 2)
  const half = (end - start) / (2 * parts)
  let sum = 0
  for (let i = 0; i < parts; i++) {
    const center = start + half * (2 * i + 1)
    for (let j = 0; j < nodes.length; j++) sum += weights[j] * fn(center + half * nodes[j])
  }
  return sum * half
}

// Integrate over the chi denominator when subtracting power from one loses the small tail.
// Only the upper 40 normal SDs and 40 units around the chi mode can contribute in double precision.
function smallBeta(df: number, ncp: number, critical: number, two: boolean) {
  const a = critical / Math.sqrt(df)
  if (a === 0) return z2p(-ncp)
  const center = Math.sqrt(df - 1)
  const low = Math.max(0, center - 40)
  const high = center + 40
  function conditional(y: number) {
    const cut = a * y
    const mass = z2p(cut - ncp) - (two ? z2p(-cut - ncp) : 0)
    return (2 * gammaWeight(df / 2, (y * y) / 2) * mass) / y
  }
  if (Math.abs(a) <= 1) return integrate(low, high, conditional)
  // Change variables where the normal CDF transitions more sharply than the chi density.
  const scale = Math.abs(a)
  const end = Math.min(high, (40 + ncp) / scale)
  const start = Math.max(low, (ncp - 40) / scale)
  const middle =
    start < end ? integrate(start * scale, end * scale, (x) => conditional(x / scale)) / scale : 0
  return middle + (a > 0 && end < high ? integrate(Math.max(low, end), high, conditional) : 0)
}

/**
 * Return degrees of freedom, noncentrality, the upper critical value, power and type II error probability.
 * For two tails the lower critical value is the negative of the upper one.
 *
 * 返回自由度、非中心参数、上侧临界值、检验力与第二类错误概率。双侧检验的下侧临界值取上侧临界值的相反数。
 *
 * @param design - Design and standardized effect under the alternative.
 *
 * 检验设计及备择假设下的标准化效应量。
 */
export function tTestPower(design: TTestDesign) {
  const { df, critical, two, lambda } = parameters(design)
  const ncp = Math.sqrt(lambda)
  const power = noncentralPower(design.alpha, 1, df, !two)(lambda)
  const beta = lambda > 0 && power > 0.9999 ? smallBeta(df, ncp, critical, two) : 1 - power
  return { df, ncp, critical, power, beta }
}

/**
 * Return the null p-value and rejection decision, including the critical boundary.
 * Negative observations in an upper-tail test have p-values above 0.5.
 *
 * 返回零假设下的 p 值及是否拒绝零假设。拒绝域包含临界点，右尾检验中负的观测值对应大于 0.5 的 p 值。
 *
 * @param design - Design defining the null distribution and rejection region.
 *
 * 确定零假设分布与拒绝域的检验设计。
 * @param observed - Finite signed t statistic.
 *
 * 带符号的有限 t 统计量。
 */
export function tTestObservation(design: TTestDesign, observed: number) {
  if (!Number.isFinite(observed)) invalidValue()
  const { df, critical, two } = parameters(design)
  const tail = t2p(observed, df, two)
  const p = !two && observed < 0 ? 1 - tail : tail
  return { p, reject: (two ? Math.abs(observed) : observed) >= critical }
}

function validate(df: number, ncp: number) {
  if (!Number.isInteger(df) || df < 1 || df > 2e6)
    throw new RangeError(
      tx('自由度须为 1 至 200 万的整数', 'Use integer degrees of freedom from 1 to 2,000,000.'),
    )
  if (!Number.isFinite(ncp) || Math.abs(ncp) > 1e5)
    throw new RangeError(
      tx('非中心参数的绝对值不得超过 10 万', 'Use a noncentrality magnitude up to 100,000.'),
    )
}

/**
 * Evaluate the central or noncentral t density.
 *
 * 计算中心或非中心 t 分布的概率密度。
 *
 * @param t - Finite evaluation point.
 *
 * 取密度处的有限 t 值。
 * @param df - Integer degrees of freedom from 1 to 2,000,000.
 *
 * 自由度，取 1 至 2,000,000 的整数。
 * @param ncp - Signed noncentrality, at most 100,000 in magnitude. Defaults to zero.
 *
 * 带符号的非中心参数，绝对值不超过 100,000，默认为 0。
 */
export function tDensity(t: number, df: number, ncp = 0) {
  validate(df, ncp)
  if (!Number.isFinite(t)) invalidValue()
  if (ncp === 0)
    return (
      betaWeight(0.5, df / 2, 1 / df) *
      Math.exp(((df + 1) / 2) * (Math.log1p(1 / df) - Math.log1p((t * t) / df)))
    )
  // For y ~ chi(df), integrate y φ(t y / √df − δ) / √df. In units v = y √(1 + t²/df)
  // the integrand decreases at least as fast as a unit Gaussian away from its mode.
  const scale = Math.hypot(Math.sqrt(df), t)
  const slope = t / scale
  const b = slope * ncp
  const radius = Math.hypot(b, 2 * Math.sqrt(df))
  const mode = b < 0 ? (2 * df) / (radius - b) : (radius + b) / 2
  const y = (mode * Math.sqrt(df)) / scale
  // Use mode − b = df / mode to avoid cancellation near a large noncentrality.
  const z = (df * slope) / mode - (ncp * df) / scale / scale
  const peak =
    (2 * gammaWeight(df / 2, (y * y) / 2) * Math.exp((-z * z) / 2)) /
    (Math.sqrt(2 * Math.PI) * scale)
  if (peak === 0) return 0
  return (
    peak *
    integrate(-Math.min(10, mode), 10, (w) => Math.exp(-df * deviance(w / mode) - (w * w) / 2))
  )
}

/**
 * Draw a t statistic from independent normal and chi-square quantiles.
 *
 * 利用独立的正态与卡方分位数生成一个 t 统计量。
 *
 * @param df - Integer degrees of freedom from 1 to 2,000,000.
 *
 * 自由度，取 1 至 2,000,000 的整数。
 * @param ncp - Signed noncentrality, at most 100,000 in magnitude. Use zero under the null.
 *
 * 带符号的非中心参数，绝对值不超过 100,000。零假设下取 0。
 * @param random - Generator of independent uniform values in [0, 1), called twice per draw.
 *
 * 在 [0, 1) 上产生独立均匀随机数的函数，每次抽样调用两次。
 */
export function drawT(df: number, ncp: number, random: () => number) {
  validate(df, ncp)
  const u = random(),
    v = random()
  if (!Number.isFinite(u) || !Number.isFinite(v) || u < 0 || u >= 1 || v < 0 || v >= 1)
    throw new RangeError(tx('随机数须在 [0, 1) 内', 'Uniform draws must lie in [0, 1).'))
  return (ncp + p2z(u || Number.EPSILON)) / Math.sqrt(p2c(v || Number.EPSILON, df) / df)
}
