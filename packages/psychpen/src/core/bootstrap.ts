import { tx } from '../locale.ts'
import { checkBootstrap, choice } from '../validation.ts'
import { median, sum, vari, min, max, range, mean, quantile, std } from './base.ts'
import { p2z, z2p } from './distribution/z.ts'
import { rowSampler } from './mediation/sample.ts'
import { standardizedMoment } from './moments.ts'
import { minParallelRows, resample } from './parallel/resample.ts'
import { runSync } from './parallel/sync.ts'

/**
 * Settings for a two-sided bootstrap interval.
 *
 * 双侧 Bootstrap 置信区间的计算选项。
 */
export interface BootstrapOptions {
  /**
   * Number of resamples, from 100 to 100,000. Defaults to 1,000.
   *
   * 重抽样次数，取 100 至 100,000，默认为 1,000。
   */
  samples?: number
  /**
   * Confidence level strictly between 0 and 1. Defaults to 0.95.
   *
   * 置信水平，大于 0 且小于 1，默认为 0.95。
   */
  confidence?: number
  /**
   * Percentile (default), basic (reverse percentile) or bias-corrected and accelerated (BCa).
   *
   * 百分位法（默认）、基本法（反向百分位法）或偏差校正加速法（BCa）。
   */
  method?: 'percentile' | 'basic' | 'bca'
  /**
   * Integer seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 随机种子，取 0 至 2,147,483,647 的整数，默认为 2026。
   */
  seed?: number
}

/**
 * Original estimate, bootstrap interval, standard error, bias and settings used.
 *
 * 原样本估计值、Bootstrap 置信区间、标准误、偏差及实际使用的设置。
 */
export interface BootstrapResult extends Required<BootstrapOptions> {
  /**
   * Statistic evaluated on the original sample.
   *
   * 原样本的统计量。
   */
  estimate: number
  /**
   * Lower and upper confidence limits, in that order.
   *
   * 依次为置信区间下限和上限。
   */
  ci: [number, number]
  /**
   * Sample standard deviation of the bootstrap estimates.
   *
   * Bootstrap 估计值的样本标准差，即标准误。
   */
  se: number
  /**
   * Mean bootstrap estimate minus the original estimate.
   *
   * Bootstrap 估计值的均值减去原样本估计值。
   */
  bias: number
}

function undefinedBCa(): never {
  throw new RangeError(
    tx(
      '无法估计 BCa 校正量，请检查重抽样和逐一删除观测后的统计量是否有变异',
      'Cannot estimate the BCa correction. Check variation in the bootstrap and leave-one-out estimates.',
    ),
  )
}

function bcaTails<T>(
  data: T[],
  evaluate: (sample: T[]) => number,
  estimates: Float64Array,
  estimate: number,
  tail: number,
) {
  let rank = 0
  for (const value of estimates) rank += value < estimate ? 1 : value === estimate ? 0.5 : 0
  const z0 = p2z(rank / estimates.length)
  if (!Number.isFinite(z0)) undefinedBCa()

  const jackknife = new Float64Array(data.length)
  for (let i = 0; i < data.length; i++) jackknife[i] = evaluate(data.toSpliced(i, 1))
  // Jackknife influences have the opposite sign to centered leave-one-out estimates.
  const a = -standardizedMoment(jackknife, 3) / (6 * Math.sqrt(data.length))
  function adjust(z: number) {
    const d = 1 - a * (z0 + z)
    if (!(d > 0)) undefinedBCa()
    return z2p(z0 + (z0 + z) / d)
  }
  const z = p2z(tail)
  return [adjust(z), adjust(-z)]
}

/**
 * Resample independent observations with replacement, keeping the original sample size.
 * Quantiles use linear interpolation. BCa counts ties with half weight and uses one
 * leave-one-out estimate per observation to calculate acceleration.
 *
 * 按原样本量对独立观测进行有放回重抽样。分位数采用线性插值。
 * BCa 计算偏差校正量时对并列值计半权，并逐一删除观测来估计加速系数。
 *
 * @typeParam T - One observation, such as a score or a row of paired measurements.
 *
 * 一条观测的类型，例如单个分数或含有配对测量值的一行记录。
 * @param data - At least two observations. Keep paired measurements in the same row.
 *
 * 至少两个观测。配对测量值放在同一行。
 * @param statistic - Return one finite number for each sample. Object references are shared, so leave row contents unchanged.
 *
 * 每次返回一个有限数值。各样本共享行对象，请勿修改行内数据。
 * @param options - Resampling and interval settings. Defaults to 1,000 draws and a 95% percentile interval.
 *
 * 重抽样和区间设置。默认重抽样 1,000 次，用百分位法计算 95% 置信区间。
 * @returns Original estimate, bootstrap standard error, bias, interval and settings used.
 *
 * 返回原样本估计值、重抽样标准误、偏差、置信区间和实际使用的设置。
 * @throws If any estimate is nonfinite or the requested BCa correction is undefined.
 *
 * 任一估计值非有限数或无法计算所需的 BCa 校正量时抛出异常。
 */
export function bootstrap<T>(
  data: ArrayLike<T>,
  statistic: (
    /**
     * Original sample, bootstrap resample or leave-one-out sample for BCa.
     *
     * 原样本、重抽样样本或 BCa 法逐一删除观测后得到的样本。
     */
    sample: T[],
  ) => number,
  options: BootstrapOptions = {},
): BootstrapResult {
  const { samples = 1000, confidence = 0.95, method = 'percentile', seed = 2026 } = options
  checkBootstrap(samples, seed)
  choice(method, ['percentile', 'basic', 'bca'])
  if (!Number.isFinite(confidence) || confidence <= 0 || confidence >= 1)
    throw new RangeError(
      tx('置信水平须大于 0 且小于 1', 'Confidence must lie strictly between 0 and 1'),
    )
  const rows = Array.from(data)
  const n = rows.length
  if (n < 2) throw new RangeError(tx('至少需要两个观测', 'At least two observations are required'))

  function evaluate(sample: T[]) {
    const value = statistic(sample)
    if (!Number.isFinite(value))
      throw new RangeError(
        tx('每次计算的统计量都须为有限数', 'The statistic must be finite for every sample'),
      )
    return value
  }
  const estimate = evaluate(rows.slice())
  const draw = rowSampler(seed)
  const estimates = new Float64Array(samples)
  // Only known, pure statistics on numeric rows can move to another realm.
  const key = n * samples >= minParallelRows ? statistics.findIndex((fn) => fn === statistic) : -1
  if (key >= 0 && rows.every((v): v is T & number => typeof v === 'number')) {
    const model = { kind: 'statistic' as const, columns: [rows], statistic: key }
    const { used } = runSync(
      resample(model, statisticTask(model).evaluate, draw, [estimates], samples),
    )
    if (used < samples)
      throw new RangeError(
        tx('每次重抽样的统计量都须为有限数', 'The statistic must be finite for every sample'),
      )
  } else {
    const indices = new Uint32Array(n)
    for (let i = 0; i < samples; i++) {
      draw(indices)
      const sample = Array<T>(n)
      for (let j = 0; j < n; j++) sample[j] = rows[indices[j]]
      estimates[i] = evaluate(sample)
    }
  }

  const tail = (1 - confidence) / 2
  const [lower, upper] =
    method === 'bca' ? bcaTails(rows, evaluate, estimates, estimate, tail) : [tail, 1 - tail]
  const se = std(estimates)
  // Center before averaging to preserve small biases on a large baseline.
  const centered = mean(estimates.map((v) => v - estimate))
  const bias = Number.isFinite(centered) ? centered : mean(estimates) - estimate
  estimates.sort()
  const low = quantile(estimates, lower, true)
  const high = quantile(estimates, upper, true)
  const ci: [number, number] =
    method === 'basic' ? [estimate + (estimate - high), estimate + (estimate - low)] : [low, high]
  return { estimate, ci, se, bias, samples, confidence, method, seed }
}

const statistics = [mean, median, std, vari, sum, min, max, range]
export function statisticTask({ columns, statistic }: { columns: number[][]; statistic: number }) {
  const fn = statistics[statistic],
    data = columns[0]
  const sample = Array<number>(data.length)
  return {
    width: 1,
    evaluate: (indices: Uint32Array) => {
      for (let i = 0; i < indices.length; i++) sample[i] = data[indices[i]]
      return [fn(sample)]
    },
  }
}
