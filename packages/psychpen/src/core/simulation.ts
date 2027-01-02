import { tx } from '../locale.ts'
import { summaryAnalysis } from '../summary.ts'
import { seedValue } from '../validation.ts'
import { p2t } from './distribution/t.ts'
import { z2p } from './distribution/z.ts'
import { normalSampler, uniformSampler } from './random.ts'

/**
 * Population for independent draws. A proportion uses Bernoulli observations.
 *
 * 独立抽样的总体。估计比例时，每次观测为伯努利变量。
 */
export type SamplingPopulation =
  | {
      /**
       * Normal distribution.
       *
       * 正态分布。
       */
      kind: 'normal'
      /**
       * Population mean, from −100,000 to 100,000.
       *
       * 总体均值，取 −100,000 至 100,000。
       */
      mean: number
      /**
       * Population SD, from 0.0001 to 100,000.
       *
       * 总体标准差，取 0.0001 至 100,000。
       */
      std: number
    }
  | {
      /**
       * Continuous uniform distribution.
       *
       * 连续均匀分布。
       */
      kind: 'uniform'
      /**
       * Lower bound, at least −100,000.
       *
       * 下界，不低于 −100,000。
       */
      min: number
      /**
       * Upper bound, at most 100,000 and at least 0.0001 above the lower bound.
       *
       * 上界，不高于 100,000，且至少比下界大 0.0001。
       */
      max: number
    }
  | {
      /**
       * Exponential distribution.
       *
       * 指数分布。
       */
      kind: 'exponential'
      /**
       * Rate (reciprocal mean), from 0.0001 to 100,000.
       *
       * 速率（均值的倒数），取 0.0001 至 100,000。
       */
      rate: number
    }
  | {
      /**
       * Binomial count.
       *
       * 二项分布的成功次数。
       */
      kind: 'binomial'
      /**
       * Independent trials per observation, an integer from 1 to 100.
       *
       * 每个观测值包含的独立试验次数，取 1 至 100 的整数。
       */
      trials: number
      /**
       * Success probability in [0, 1].
       *
       * 成功概率，取 [0, 1]。
       */
      p: number
    }
  | {
      /**
       * Bernoulli outcome.
       *
       * 伯努利试验结果。
       */
      kind: 'proportion'
      /**
       * Population proportion in [0, 1].
       *
       * 总体比例，取 [0, 1]。
       */
      p: number
    }

/**
 * Settings shared by all samples in one simulation.
 *
 * 各次抽样共用的模拟设置。
 */
export interface SamplingOptions {
  /**
   * Distribution of individual observations.
   *
   * 单个观测值服从的分布。
   */
  population: SamplingPopulation
  /**
   * Sample size, an integer from 1 to 1,000. A t interval requires at least 2.
   *
   * 每次抽取的样本量，取 1 至 1,000 的整数。t 区间至少需要 2 个观测值。
   */
  n: number
  /**
   * Integer from 0 to 2,147,483,647. Defaults to 42.
   *
   * 随机种子，取 0 至 2,147,483,647 的整数，默认为 42。
   */
  seed?: number
  /**
   * Two-sided confidence level from 0.01 to 0.9999 for a normal mean (t)
   * or a proportion (Wilson without continuity correction). Omit to skip intervals.
   *
   * 双侧置信水平，取 0.01 至 0.9999。正态总体均值用 t 区间，比例用无连续性校正的 Wilson 区间。
   * 省略时不计算区间。
   */
  confidence?: number
}

/**
 * Equal-width histogram. The end bins also collect observations beyond the displayed range.
 *
 * 等宽直方图。首尾两组还包括超出显示范围的观测值。
 */
export interface SamplingBins {
  /**
   * Left edge of the first displayed bin. Internal boundaries belong to the bin on the right.
   *
   * 显示范围的左端点。内部边界值计入右侧组。
   */
  start: number
  /**
   * Bin width.
   *
   * 组距。
   */
  width: number
  /**
   * Population probabilities or observed counts, in ascending order of the bins.
   *
   * 各组的总体概率或实测频数，按组从小到大排列。
   */
  values: number[]
}

/**
 * Interval for one simulated sample.
 *
 * 单次抽样得到的置信区间。
 */
export interface SamplingInterval {
  /**
   * Sample mean or proportion.
   *
   * 样本均值或比例。
   */
  estimate: number
  /**
   * Lower endpoint.
   *
   * 下限。
   */
  lower: number
  /**
   * Upper endpoint.
   *
   * 上限。
   */
  upper: number
  /**
   * Whether the closed interval contains the true parameter.
   *
   * 闭区间是否包含真值。
   */
  covers: boolean
}

/**
 * Snapshot of a sampling simulation. Empty estimates are undefined.
 *
 * 抽样模拟的当前结果。尚无法估计的统计量为 undefined。
 */
export interface SamplingResult {
  /**
   * Total number of samples drawn.
   *
   * 累计抽样次数。
   */
  count: number
  /**
   * True mean or proportion.
   *
   * 总体均值或比例。
   */
  populationMean: number
  /**
   * SD of individual observations.
   *
   * 单个观测值的总体标准差。
   */
  populationSD: number
  /**
   * Population SD divided by the square root of the sample size.
   *
   * 样本均值的理论标准误，等于总体标准差除以样本量的平方根。
   */
  theoreticalSE: number
  /**
   * Sample SD of all simulated means, available after two samples.
   *
   * 所有模拟样本均值的样本标准差，至少抽样两次后可用。
   */
  simulatedSE?: number
  /**
   * Most recent sample, empty before the first draw.
   *
   * 最近一次抽取的样本，首次抽样前为空。
   */
  sample: number[]
  /**
   * Mean of the most recent sample.
   *
   * 最近一次抽样的均值。
   */
  estimate?: number
  /**
   * Average of all sample means.
   *
   * 历次样本均值的平均值。
   */
  mean?: number
  /**
   * Population probabilities.
   *
   * 总体各组概率。
   */
  population: SamplingBins
  /**
   * Counts for the most recent sample, using the population bins.
   *
   * 最近一次抽样的各组频数，与总体使用相同分组。
   */
  observed: SamplingBins
  /**
   * Counts for the means of all samples.
   *
   * 历次样本均值的各组频数。
   */
  means: SamplingBins
  /**
   * Last 24 intervals, oldest first. Empty when confidence is omitted.
   *
   * 最近 24 个区间，按抽样先后排列。未设置置信水平时为空。
   */
  intervals: SamplingInterval[]
  /**
   * Total number of intervals covering the true value across all draws, if requested.
   *
   * 启用区间估计后，历次抽样中覆盖真值的区间总数。
   */
  covered?: number
  /**
   * Fraction of all intervals covering the true value, available after the first interval.
   *
   * 覆盖真值的区间占全部区间的比例，首次估计区间后可用。
   */
  coverage?: number
}

function bins(start: number, width: number, length: number): SamplingBins {
  return { start, width, values: Array<number>(length).fill(0) }
}

function index({ start, width, values }: SamplingBins, x: number) {
  return Math.min(values.length - 1, Math.max(0, Math.floor((x - start) / width)))
}

// Evaluate CDFs on the unit scale to avoid subtracting a large location from a narrow bin.
function continuous(start: number, width: number, cdf: (boundary: number) => number) {
  const histogram = bins(start, width, 24)
  let prev = 0
  for (let i = 0; i < 24; i++) {
    const cum = i === 23 ? 1 : cdf(i + 1)
    histogram.values[i] = cum - prev
    prev = cum
  }
  return histogram
}

function discrete(trials: number, p: number, n: number) {
  const total = n * trials
  const step = Math.max(1, Math.round(Math.sqrt(total * p * (1 - p)) / 3))
  const length = Math.min(25, Math.ceil((total + 1) / step))
  const first = Math.max(0, Math.min(total + 1 - length * step, Math.round(total * p - 12 * step)))
  return bins((first - 0.5) / n, step / n, length)
}

function binomial(trials: number, p: number, seed: number) {
  const uniform = uniformSampler(seed)
  // Start at the mode so that both recurrences stay bounded, including endpoint probabilities.
  const mode = Math.min(trials, Math.floor((trials + 1) * p))
  const mass = Array<number>(trials + 1)
  mass[mode] = 1
  for (let k = mode; k > 0; k--) mass[k - 1] = (mass[k] * k * (1 - p)) / ((trials - k + 1) * p)
  for (let k = mode; k < trials; k++)
    mass[k + 1] = (mass[k] * (trials - k) * p) / ((k + 1) * (1 - p))
  const sum = mass.reduce((a, b) => a + b)
  const histogram = discrete(trials, p, 1)
  let cumulative = 0
  const cdf = mass.map((x, k) => {
    histogram.values[index(histogram, k)] += x / sum
    cumulative += x
    return cumulative / sum
  })
  function draw() {
    const u = uniform()
    let left = 0,
      right = trials
    while (left < right) {
      const mid = (left + right) >>> 1
      if (cdf[mid] >= u) right = mid
      else left = mid + 1
    }
    return left
  }
  return { mean: trials * p, sd: Math.sqrt(trials * p * (1 - p)), histogram, draw }
}

function inRange(x: number, min: number, max: number) {
  return Number.isFinite(x) && x >= min && x <= max
}

function model(population: SamplingPopulation, seed: number) {
  const { kind } = population
  switch (kind) {
    case 'normal': {
      const { mean, std } = population
      if (!inRange(mean, -100000, 100000) || !inRange(std, 0.0001, 100000))
        throw new RangeError(
          tx(
            '均值须在 ±100000 内，标准差须在 0.0001 至 100000 之间。',
            'Use a mean within ±100000 and an SD from 0.0001 to 100000.',
          ),
        )
      const { draw } = normalSampler(seed)
      return {
        mean,
        sd: std,
        histogram: continuous(mean - 3 * std, std / 4, (i) => z2p((i - 12) / 4)),
        draw,
      }
    }
    case 'uniform': {
      const { min, max } = population
      if (!inRange(min, -100000, 100000) || !inRange(max, min + 0.0001, 100000))
        throw new RangeError(
          tx(
            '均匀分布上下界须在 ±100000 内，上界至少比下界大 0.0001。',
            'Use bounds within ±100000, with an upper bound at least 0.0001 above the lower bound.',
          ),
        )
      const width = max - min
      const histogram = bins(min, width / 24, 24)
      histogram.values.fill(1 / 24)
      const uniform = uniformSampler(seed)
      return {
        mean: min + width / 2,
        sd: width / Math.sqrt(12),
        histogram,
        draw: () => uniform() - 0.5,
      }
    }
    case 'exponential': {
      const { rate } = population
      if (!inRange(rate, 0.0001, 100000))
        throw new RangeError(
          tx('速率须在 0.0001 至 100000 之间。', 'Use a rate from 0.0001 to 100000.'),
        )
      const uniform = uniformSampler(seed)
      return {
        mean: 1 / rate,
        sd: 1 / rate,
        histogram: continuous(0, 0.2 / rate, (i) => -Math.expm1(-0.2 * i)),
        draw: () => -Math.log1p(-uniform()) / rate,
      }
    }
    case 'binomial':
    case 'proportion': {
      const trials = kind === 'binomial' ? population.trials : 1
      if (!Number.isInteger(trials) || !inRange(trials, 1, 100))
        throw new RangeError(
          tx(
            '每个观测的试验次数须为 1 至 100 的整数。',
            'Use an integer from 1 to 100 trials per observation.',
          ),
        )
      if (!inRange(population.p, 0, 1))
        throw new RangeError(tx('概率须在 0 至 1 之间。', 'Use a probability from 0 to 1.'))
      return binomial(trials, population.p, seed)
    }
    default:
      throw new RangeError(tx('请选择有效的总体分布。', 'Select a valid population distribution.'))
  }
}

/**
 * Create a reproducible simulation of independent samples. Restart with the same settings and seed
 * to replay the stream. Changing the batch size does not change the samples.
 *
 * 创建可复现的独立抽样模拟。以相同设置和种子重新创建可重放同一序列，每批次数不改变抽样结果。
 *
 * @param options - Population, sample size, seed and optional confidence level.
 *
 * 总体、样本量、种子和可选的置信水平。
 * @returns A function that adds the requested samples and returns a snapshot.
 *
 * 返回一个函数，每次调用追加指定次数的抽样并返回当前结果。
 * @throws If the settings, population parameters or number of draws are out of range.
 *
 * 模拟设置、总体参数或抽样次数越界时抛出异常。
 */
export function samplingSimulation({ population, n, seed = 42, confidence }: SamplingOptions): (
  /**
   * Additional samples, an integer from 0 to 1,000. Defaults to 1. Pass 0 to inspect without drawing.
   *
   * 新增抽样次数，取 0 至 1,000 的整数，默认为 1。传入 0 只查看当前结果。
   */
  samples?: number,
) => SamplingResult {
  const { kind } = population
  const minimum = confidence !== undefined && kind === 'normal' ? 2 : 1
  if (!Number.isInteger(n) || n < minimum || n > 1000)
    throw new RangeError(
      tx(
        '样本量须为 {0} 至 1000 的整数。',
        'Use an integer sample size from {0} to 1000.',
        minimum,
      ),
    )
  if (confidence !== undefined) {
    if (kind !== 'normal' && kind !== 'proportion')
      throw new RangeError(
        tx(
          '区间估计仅适用于正态总体均值或比例。',
          'Intervals require a normal mean or proportion.',
        ),
      )
    if (!Number.isFinite(confidence) || confidence < 0.01 || confidence > 0.9999)
      throw new RangeError(
        tx('置信水平须在 0.01 至 0.9999 之间。', 'Use a confidence level from 0.01 to 0.9999.'),
      )
  }
  const { mean, sd, histogram, draw } = model(population, seedValue(seed))
  const theoreticalSE = sd / Math.sqrt(n)
  const offset = kind === 'normal' || kind === 'uniform' ? mean : 0
  const scale = kind === 'normal' ? sd : kind === 'uniform' ? population.max - population.min : 1
  const means =
    kind === 'binomial' || kind === 'proportion'
      ? discrete(kind === 'binomial' ? population.trials : 1, population.p, n)
      : n === 1
        ? bins(histogram.start, histogram.width, histogram.values.length)
        : bins(mean - 3 * theoreticalSE, theoreticalSE / 4, 24)
  const critical = confidence !== undefined && kind === 'normal' ? p2t(1 - confidence, n - 1) : 0
  let count = 0,
    covered = 0,
    average = 0,
    ss = 0,
    estimate = 0
  const intervals: SamplingInterval[] = []
  const sample = new Float64Array(n)
  function next() {
    let total = 0
    for (let i = 0; i < n; i++) {
      sample[i] = draw()
      total += sample[i]
    }
    // Keep the location out of the running moments for narrow distributions far from zero.
    const value = total / n
    estimate = offset + scale * value
    const delta = value - average
    average += delta / ++count
    ss += delta * (value - average)
    means.values[index(means, estimate)]++
    if (confidence !== undefined) {
      let lower: number, upper: number
      if (kind === 'normal') {
        let squares = 0
        for (const x of sample) squares += (x - value) ** 2
        const margin = critical * Math.sqrt(squares / (n - 1) / n)
        lower = offset + scale * (value - margin)
        upper = offset + scale * (value + margin)
      } else {
        const result = summaryAnalysis({
          method: 'proportion',
          n,
          successes: total,
          alpha: 1 - confidence,
        })
        if (!result.ci)
          throw new Error(tx('无法估计比例区间。', 'Could not estimate a proportion interval.'))
        ;[lower, upper] = result.ci
      }
      const covers = lower <= mean && mean <= upper
      if (covers) covered++
      if (intervals.length === 24) intervals.shift()
      intervals.push({ estimate, lower, upper, covers })
    }
  }
  return (samples = 1) => {
    if (!Number.isInteger(samples) || samples < 0 || samples > 1000)
      throw new RangeError(
        tx('每批抽样次数须为 0 至 1000 的整数。', 'Use an integer from 0 to 1000 draws per batch.'),
      )
    for (let i = 0; i < samples; i++) next()
    const observed = bins(histogram.start, histogram.width, histogram.values.length)
    const current = count ? Array.from(sample, (x) => offset + scale * x) : []
    for (const x of current) observed.values[index(observed, x)]++
    return {
      count,
      populationMean: mean,
      populationSD: sd,
      theoreticalSE,
      simulatedSE: count > 1 ? scale * Math.sqrt(ss / (count - 1)) : undefined,
      sample: current,
      estimate: count ? estimate : undefined,
      mean: count ? offset + scale * average : undefined,
      population: { ...histogram, values: histogram.values.slice() },
      observed,
      means: { ...means, values: means.values.slice() },
      intervals: intervals.map((v) => ({ ...v })),
      covered: confidence === undefined ? undefined : covered,
      coverage: confidence !== undefined && count ? covered / count : undefined,
    }
  }
}
