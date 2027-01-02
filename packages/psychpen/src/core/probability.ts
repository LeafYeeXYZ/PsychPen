import { tx } from '../locale.ts'
import { choice } from '../validation.ts'
import { f2p, p2c, p2f, p2t, p2z, t2p, z2p } from './distribution/index.ts'
import {
  betaTail,
  betaWeight,
  gammaWeight,
  logFTailConstant,
  positiveQuantile,
  regularizedGamma,
} from './distribution/utils.ts'

/**
 * A discrete or continuous distribution. Degrees of freedom may be fractional.
 *
 * 离散或连续概率分布。自由度可为小数。
 */
export type ProbabilityDistribution =
  | {
      /**
       * Normal distribution.
       *
       * 正态分布。
       */
      kind: 'normal'
      /**
       * Finite population mean.
       *
       * 有限总体均值。
       */
      mean: number
      /**
       * Positive, finite population standard deviation.
       *
       * 有限且大于零的总体标准差。
       */
      sd: number
    }
  | {
      /**
       * Student's t or chi-square distribution.
       *
       * t 分布或卡方分布。
       */
      kind: 't' | 'chi'
      /**
       * Degrees of freedom from 1 to 100,000.
       *
       * 自由度，取值为 1 至 100,000。
       */
      df: number
    }
  | {
      /**
       * F distribution.
       *
       * F 分布。
       */
      kind: 'f'
      /**
       * Numerator degrees of freedom from 1 to 100,000.
       *
       * 分子自由度，取值为 1 至 100,000。
       */
      df1: number
      /**
       * Denominator degrees of freedom from 1 to 100,000.
       *
       * 分母自由度，取值为 1 至 100,000。
       */
      df2: number
    }
  | {
      /**
       * Binomial distribution.
       *
       * 二项分布。
       */
      kind: 'binomial'
      /**
       * Integer number of trials from 0 to 100,000.
       *
       * 试验次数，取值为 0 至 100,000 的整数。
       */
      trials: number
      /**
       * Success probability in [0, 1].
       *
       * 成功概率，取值为 [0, 1]。
       */
      prob: number
    }
  | {
      /**
       * Poisson distribution.
       *
       * 泊松分布。
       */
      kind: 'poisson'
      /**
       * Expected count from 0 to 100,000.
       *
       * 期望次数，取值为 0 至 100,000。
       */
      lambda: number
    }

/**
 * Specify cutoffs for a probability or a target probability for quantiles.
 *
 * 指定临界值求概率，或指定目标概率求分位数。
 */
export type ProbabilityQuery =
  | {
      /**
       * Inclusive lower or upper tail.
       *
       * 含端点的左尾或右尾。
       */
      region: 'left' | 'right'
      /**
       * Finite cutoff, an integer for discrete distributions.
       *
       * 有限临界值，离散分布须用整数。
       */
      value: number
    }
  | {
      /**
       * Closed interval or its complement.
       *
       * 闭区间或其补集。
       */
      region: 'inside' | 'outside'
      /**
       * Finite lower endpoint, an integer for discrete distributions.
       *
       * 有限下限，离散分布须用整数。
       */
      lower: number
      /**
       * Finite upper endpoint no smaller than the lower endpoint, an integer for discrete distributions.
       *
       * 不小于下限的有限上限，离散分布须用整数。
       */
      upper: number
    }
  | {
      /**
       * One inclusive tail, a central interval or its complement.
       *
       * 含端点的单尾区域、中央闭区间或其补集。
       */
      region: 'left' | 'right' | 'inside' | 'outside'
      /**
       * Target probability in [0, 1]. Two cutoffs use equal tail probabilities.
       *
       * 目标概率，取值为 [0, 1]。反求两个端点时两尾等分。
       */
      probability: number
    }

type Discrete = Extract<ProbabilityDistribution, { kind: 'binomial' | 'poisson' }>
function validProbability(p: number) {
  if (!Number.isFinite(p) || p < 0 || p > 1)
    throw new RangeError(tx('概率须在 0 至 1 之间。', 'Enter a probability from 0 to 1.'))
}

const df = (v: number) => Number.isFinite(v) && v >= 1 && v <= 100000

function validate(d: ProbabilityDistribution) {
  switch (d.kind) {
    case 'normal':
      if (!Number.isFinite(d.mean) || !Number.isFinite(d.sd) || d.sd <= 0)
        throw new RangeError(
          tx('请输入均值和大于 0 的标准差。', 'Enter a mean and a positive standard deviation.'),
        )
      return
    case 'binomial':
      if (!Number.isInteger(d.trials) || d.trials < 0 || d.trials > 100000)
        throw new RangeError(
          tx('试验次数须为 0 至 100000 的整数。', 'Enter 0 to 100000 trials as an integer.'),
        )
      validProbability(d.prob)
      return
    case 'poisson':
      if (!Number.isFinite(d.lambda) || d.lambda < 0 || d.lambda > 100000)
        throw new RangeError(tx('λ 须在 0 至 100000 之间。', 'Enter λ from 0 to 100000.'))
      return
    case 'chi':
    case 't':
      if (df(d.df)) return
      break
    case 'f':
      if (df(d.df1) && df(d.df2)) return
      break
    default:
      throw new RangeError(tx('请选择分布。', 'Select a distribution.'))
  }
  throw new RangeError(
    tx('自由度须在 1 至 100000 之间。', 'Enter degrees of freedom from 1 to 100000.'),
  )
}

/**
 * Return the probability mass at a point for a discrete distribution, or the density for a continuous distribution.
 *
 * 返回离散分布在指定点的概率质量，或连续分布在该点的概率密度。
 *
 * @param distribution - Distribution and parameters.
 *
 * 分布类型及其参数。
 * @param x - Finite point. Noninteger counts have zero mass.
 *
 * 有限数值。非整数点的离散概率为零。
 * @returns Density can be infinite at zero for chi-square or F distributions.
 *
 * 卡方分布和 F 分布在零点的密度可能为正无穷。
 * @throws RangeError for invalid parameters or a nonfinite point.
 *
 * 参数无效或数值非有限时抛出 RangeError。
 */
export function distributionDensity(distribution: ProbabilityDistribution, x: number): number {
  const d = distribution
  validate(d)
  if (!Number.isFinite(x)) throw new RangeError(tx('请输入有限数值。', 'Enter a finite value.'))
  switch (d.kind) {
    case 'normal':
      return Math.exp(-0.5 * ((x - d.mean) / d.sd) ** 2) / Math.sqrt(2 * Math.PI) / d.sd
    case 't':
      return (
        Math.exp(logFTailConstant(d.df / 2, 0.5) - ((d.df + 1) / 2) * Math.log1p((x * x) / d.df)) /
        2
      )
    case 'chi':
      if (x < 0) return 0
      if (x === 0) return d.df < 2 ? Infinity : d.df === 2 ? 0.5 : 0
      return gammaWeight(d.df / 2, x / 2) / x
    case 'f':
      if (x < 0) return 0
      if (x === 0) return d.df1 < 2 ? Infinity : d.df1 === 2 ? 1 : 0
      return betaWeight(d.df1 / 2, d.df2 / 2, (d.df1 / d.df2) * x) / x
    case 'binomial': {
      const { trials: n, prob: p } = d
      if (!Number.isInteger(x) || x < 0 || x > n) return 0
      if (x === 0) return n === 0 ? 1 : Math.exp(n * Math.log1p(-p))
      if (x === n) return p ** n
      return (betaWeight(x, n - x, p / (1 - p)) * n) / (x * (n - x))
    }
    case 'poisson':
      if (!Number.isInteger(x) || x < 0) return 0
      if (x === 0) return Math.exp(-d.lambda)
      return x > 1000000 ? 0 : gammaWeight(x, d.lambda) / x
  }
}

// Use P(X ≤ x) or P(X > x) directly so that tiny tails survive.
function tail(d: ProbabilityDistribution, x: number, right: boolean): number {
  if (!Number.isFinite(x)) return Number(x < 0 === right)
  switch (d.kind) {
    case 'normal':
      return z2p((right ? d.mean - x : x - d.mean) / d.sd)
    case 't': {
      const p = t2p(x, d.df, false)
      return x < 0 === right ? 1 - p : p
    }
    case 'chi':
      return regularizedGamma(d.df / 2, Math.max(0, x) / 2, right ? 'upper' : 'lower')
    case 'f':
      if (x <= 0) return Number(right)
      return right ? f2p(x, d.df1, d.df2) : f2p(1 / x, d.df2, d.df1)
    case 'binomial': {
      if (x < 0) return Number(right)
      if (x >= d.trials) return Number(!right)
      const odds = d.prob / (1 - d.prob)
      return right ? betaTail(d.trials - x, x + 1, 1 / odds) : betaTail(x + 1, d.trials - x, odds)
    }
    case 'poisson':
      if (x < 0) return Number(right)
      return regularizedGamma(x + 1, d.lambda, right ? 'lower' : 'upper')
  }
}

function countQuantile(d: Discrete, p: number, right: boolean): number {
  const max = d.kind === 'binomial' ? d.trials : d.lambda === 0 ? 0 : Infinity
  if (p === 0 || p === 1) return (p === 0) === right ? max : 0
  if (p > 0.5) return countQuantile(d, 1 - p, !right)
  let lo = -1,
    hi = max === Infinity ? 1 : max
  // Allow for rounding at exact jumps while comparing the smaller tail.
  const boundary = p * (1 + (right ? 1 : -1) * 32 * Number.EPSILON)
  const below = (k: number) => (right ? tail(d, k, true) > boundary : tail(d, k, false) < boundary)
  while (below(hi)) hi *= 2
  while (hi - lo > 1) {
    const k = Math.floor((hi + lo) / 2)
    if (below(k)) lo = k
    else hi = k
  }
  return hi
}

function quantile(d: ProbabilityDistribution, p: number, right: boolean): number {
  switch (d.kind) {
    case 'normal':
      return d.mean + (right ? -d.sd : d.sd) * p2z(p)
    case 't':
      return (right ? 1 : -1) * p2t(p, d.df, false)
    case 'chi':
      if (right || p > 0.5) return p2c(right ? p : 1 - p, d.df)
      if (!p) return 0
      return positiveQuantile(d.df, (x) => tail(d, x, false) < p)
    case 'f':
      return right ? p2f(p, d.df1, d.df2) : 1 / p2f(p, d.df2, d.df1)
    case 'binomial':
    case 'poisson':
      return countQuantile(d, p, right)
  }
}

function limits(d: ProbabilityDistribution, query: ProbabilityQuery, discrete: boolean) {
  const { region } = query
  choice(region, ['left', 'right', 'inside', 'outside'])
  const single = region === 'left' || region === 'right'
  const cutoff = 'value' in query
  const bounds = 'lower' in query || 'upper' in query
  if ('probability' in query ? cutoff || bounds : single !== cutoff || single === bounds)
    throw new RangeError(
      tx(
        '请单独指定目标概率或对应区域的临界值。',
        'Specify the target probability or the cutoffs for the selected region.',
      ),
    )
  if ('probability' in query) {
    const p = query.probability
    validProbability(p)
    if (region === 'left') return [-Infinity, quantile(d, p, false)]
    if (region === 'right') return [quantile(d, p, true), Infinity]
    const q = (region === 'inside' ? 1 - p : p) / 2
    const lower = quantile(d, q, false)
    return [lower, q === 0.5 ? lower : quantile(d, q, true)]
  }
  function check(x: number) {
    if (!Number.isFinite(x))
      throw new RangeError(tx('请输入有限临界值。', 'Enter a finite cutoff.'))
    if (discrete && !Number.isSafeInteger(x))
      throw new RangeError(
        tx('离散分布的临界值须为整数。', 'Use integer cutoffs for a discrete distribution.'),
      )
    return x
  }
  if ('value' in query) {
    if (query.region === 'left') return [-Infinity, check(query.value)]
    return [check(query.value), Infinity]
  }
  const lo = check(query.lower),
    hi = check(query.upper)
  if (lo > hi)
    throw new RangeError(tx('下限不能大于上限。', 'The lower bound cannot exceed the upper bound.'))
  return [lo, hi]
}

/**
 * Calculate a probability or find cutoffs for a target probability. Left and right tails include the cutoff, and outside excludes both endpoints.
 *
 * 计算指定区域的概率，或根据目标概率反求临界值。左尾、右尾均含端点，区间外不含两个端点。
 *
 * @param distribution - Distribution and parameters.
 *
 * 分布类型及其参数。
 * @param query - For a target p, the left cutoff is the quantile at p and the right cutoff is the quantile at 1 − p. Intervals split the outside probability equally between the tails.
 *
 * 目标概率为 p 时，左尾取 p 分位数，右尾取 1 − p 分位数。反求区间时两尾等分区间外概率。
 * @returns Lower and upper cutoffs (infinite for unbounded ends) and the actual probability. A discrete quantile is the first count with a cumulative probability at least as large as requested, so the actual probability may differ from the target. Endpoint quantiles use 0 and the trial count for the binomial, 0 and infinity for a positive Poisson mean.
 *
 * 返回上下限（无界端取无穷）和实际概率。离散分位数取累积概率首次达到目标的整数，实际概率可能与目标不同。二项分布的端点分位数为 0 和试验次数，泊松均值为正时为 0 和正无穷。
 * @throws RangeError for invalid inputs or if the cutoffs cannot represent the target continuous probability.
 *
 * 输入无效或临界值精度不足以表示连续分布的目标概率时抛出 RangeError。
 */
export function distributionProbability(
  distribution: ProbabilityDistribution,
  query: ProbabilityQuery,
) {
  const d = distribution
  validate(d)
  const discrete = d.kind === 'binomial' || d.kind === 'poisson'
  const [lower, upper] = limits(d, query, discrete)
  const start = discrete ? lower - 1 : lower
  const left = tail(d, start, false)
  const right = tail(d, upper, true)
  const p =
    query.region === 'outside'
      ? left + right
      : lower === upper
        ? discrete && Number.isFinite(lower)
          ? distributionDensity(d, lower)
          : 0
        : left > right
          ? tail(d, start, true) - right
          : tail(d, upper, false) - left
  if (
    !Number.isFinite(p) ||
    (!discrete && 'probability' in query && Math.abs(p - query.probability) > 1e-12)
  )
    throw new RangeError(
      tx(
        '当前参数下临界值的精度不足，请调整参数。',
        'The cutoffs cannot be represented accurately. Adjust the distribution parameters.',
      ),
    )
  return { lower, upper, probability: Math.max(0, Math.min(1, p)) }
}
