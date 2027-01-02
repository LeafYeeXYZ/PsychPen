import { tx } from '../locale.ts'
import { seedValue } from '../validation.ts'
import { normalSampler } from './random.ts'

/**
 * Normal population and sampling design.
 *
 * 正态总体与抽样设计。
 */
export interface NormalPopulation {
  /**
   * Population mean between −100,000 and 100,000.
   *
   * 总体均值，在 −100,000 至 100,000 之间。
   */
  mean: number
  /**
   * Population standard deviation from 0.0001 to 100,000.
   *
   * 总体标准差，在 0.0001 至 100,000 之间。
   */
  std: number
  /**
   * Use 0 for single observations or an integer from 1 to 10,000 for samples of size df + 1.
   *
   * 单次观测取 0，样本量为 df + 1 时取 1 至 10,000 的整数。
   */
  df: number
}

/**
 * Cumulative statistics for observations or sample means.
 *
 * 观测值或样本均值的累计统计量。
 */
export interface NormalSummary {
  /**
   * Number of samples drawn.
   *
   * 累计抽样次数。
   */
  count: number
  /**
   * Running mean, zero before the first draw.
   *
   * 累计均值，首次抽样前为零。
   */
  mean: number
  /**
   * Sample SD of observations or means after at least two draws.
   *
   * 至少抽样两次后，观测值或各次样本均值的样本标准差。
   */
  sd?: number
  /**
   * Standard error of the sample mean, equal to the population SD for individual observations.
   *
   * 样本均值的理论标准误，单个观测时等于总体标准差。
   */
  theoreticalSE: number
  /**
   * Mean estimated standard error, zero for individual observations or before sampling.
   *
   * 估计标准误的均值，单个观测或尚未抽样时为零。
   */
  meanSem: number
  /**
   * Frequencies in 21 bins centered on the population mean with width half the true standard error.
   * Bins include the left endpoint. The outermost bins extend to infinity.
   *
   * 以总体均值为中心、组距为真实标准误一半的 21 组频数。各组含左端点，首尾两组延伸至无穷。
   */
  values: number[]
  /**
   * Frequencies for t statistics in 21 bins centered on zero with width 0.4.
   * Endpoint rules match values. All counts are zero for individual observations.
   *
   * t 值频数，分为以零为中心、组距为 0.4 的 21 组。端点规则同 values，单个观测时各组均为零。
   */
  scores: number[]
}
interface Trial {
  value: number
  sem: number
  t: number
}

const HALF = 10
const bins = () => Array.from({ length: 2 * HALF + 1 }, () => 0)
export function emptySummary() {
  return { count: 0, mean: 0, squaredDeviation: 0, meanSem: 0, values: bins(), scores: bins() }
}

/**
 * Draw one normal observation for `df = 0`. Otherwise summarize `df + 1` observations.
 * `df = 0` 时抽取一个正态观测值，否则汇总 `df + 1` 个观测值。
 */
export function drawTrial({ mean, std, df }: NormalPopulation, draw: () => number): Trial {
  if (!df) return { value: mean + std * draw(), sem: 0, t: 0 }
  // Work on the standard normal scale to avoid cancellation for large population means.
  let average = 0
  let sum = 0
  const n = df + 1
  for (let i = 1; i <= n; i++) {
    const z = draw()
    const delta = z - average
    average += delta / i
    sum += delta * (z - average)
  }
  const sem = Math.sqrt(sum / df / n)
  if (!sem)
    throw new Error(
      tx('样本标准误为零，请重新抽样', 'Sample standard error is zero. Draw a new sample'),
    )
  return { value: mean + std * average, sem: std * sem, t: average / sem }
}

function valueAxis({ mean, std, df }: NormalPopulation) {
  return { center: mean, width: std / Math.sqrt(df + 1) / 2 }
}
const tAxis = { center: 0, width: 0.4 }

function bin(value: number, axis: typeof tAxis) {
  const position = HALF + Math.floor((value - axis.center) / axis.width + 0.5)
  return Math.min(2 * HALF, Math.max(0, position))
}

/**
 * Update bin counts and running statistics without retaining individual trials.
 * 更新分箱计数和累积统计量，不保存单次抽样结果。
 */
export function accumulate(
  previous: ReturnType<typeof emptySummary>,
  batch: Trial[],
  population: NormalPopulation,
) {
  const summary = { ...previous, values: [...previous.values], scores: [...previous.scores] }
  const axis = valueAxis(population)
  for (const { value, sem, t } of batch) {
    summary.count++
    const delta = value - summary.mean
    summary.mean += delta / summary.count
    summary.squaredDeviation += delta * (value - summary.mean)
    summary.meanSem += (sem - summary.meanSem) / summary.count
    summary.values[bin(value, axis)]++
    if (population.df) summary.scores[bin(t, tAxis)]++
  }
  return summary
}

/**
 * Simulate normal observations or paired series of sample means and t statistics.
 * Recreate with the same seed to replay the draws independently of batch size.
 *
 * 模拟正态观测值，或同时模拟各次抽样的均值和 t 值。以相同种子重新创建即可复现抽样，结果不受分批方式影响。
 *
 * @param population - Normal population and degrees of freedom.
 *
 * 正态总体与自由度。
 * @param seed - Integer from 0 to 2,147,483,647. Defaults to 42.
 *
 * 随机种子，取 0 至 2,147,483,647 的整数，默认为 42。
 * @returns A function that advances the simulation and returns an independent snapshot.
 *
 * 返回一个函数，每次调用推进模拟并返回独立的结果快照。
 * @throws If a parameter or batch size is out of range or a sample has zero variance.
 *
 * 参数或抽样次数超出范围、样本方差为零时抛出异常。
 */
export function normalSimulation(
  { mean, std, df }: NormalPopulation,
  seed = 42,
): (
  /**
   * Additional draws from 0 to 1,000. Defaults to 1. Pass 0 to inspect without sampling.
   *
   * 新增抽样次数，取 0 至 1,000 的整数，默认为 1。传 0 只查看当前结果。
   */
  samples?: number,
) => NormalSummary {
  if (!(
    Number.isFinite(mean) &&
    Math.abs(mean) <= 100000 &&
    Number.isFinite(std) &&
    std >= 0.0001 &&
    std <= 100000 &&
    Number.isInteger(df) &&
    df >= 0 &&
    df <= 10000
  ))
    throw new RangeError(
      tx(
        '请检查正态总体参数与自由度',
        'Check the normal population parameters and degrees of freedom.',
      ),
    )
  // Accumulate before the location shift so a large mean cannot erase the variation.
  const population = { mean: 0, std: 1, df }
  const { fill: fillNormals } = normalSampler(seedValue(seed), (df + 1) * 1000)
  let summary = emptySummary()
  const values = new Float64Array(df + 1)
  let index = 0
  function next() {
    return values[index++]
  }
  return (samples = 1) => {
    if (!Number.isInteger(samples) || samples < 0 || samples > 1000)
      throw new RangeError(
        tx('每批抽样次数须为 0 至 1000 的整数。', 'Use an integer from 0 to 1000 draws per batch.'),
      )
    const batch = Array.from({ length: samples }, () => {
      fillNormals(values)
      index = 0
      return drawTrial(population, next)
    })
    summary = accumulate(summary, batch, population)
    const { count, squaredDeviation } = summary
    return {
      count,
      mean: count ? mean + std * summary.mean : 0,
      meanSem: std * summary.meanSem,
      sd: count > 1 ? std * Math.sqrt(squaredDeviation / (count - 1)) : undefined,
      theoreticalSE: std / Math.sqrt(df + 1),
      values: summary.values.slice(),
      scores: summary.scores.slice(),
    }
  }
}
