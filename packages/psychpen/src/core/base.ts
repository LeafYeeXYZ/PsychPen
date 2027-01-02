import { integerCounts } from './frequency.ts'
import {
  centeredProduct,
  centeredSquares,
  meanOffset,
  MIN_NORMAL,
  scaleForCorrelation,
  spread,
  standardizedMoment,
} from './moments.ts'

/**
 * Numeric observations supplied as a plain array or a double-precision typed array.
 *
 * 用普通数组或双精度浮点型数组存储的一列数值观测。
 *
 * @inline
 */
type Sample = number[] | Float64Array

/**
 * Return an ascending copy as a Float64Array. Leave the input unchanged.
 *
 * 返回按升序排列的 Float64Array 副本，保留原数据顺序。
 *
 * @param data - Observations in any order, including repeated values.
 *
 * 待排序的观测值，允许重复。
 */
export function sortedCopy(data: Sample) {
  const counts = integerCounts(data)
  if (counts) {
    const { low, bins } = counts
    const out = new Float64Array(data.length)
    let start = 0
    for (let i = 0; i < bins.length; i++) {
      if (bins[i]) out.fill(low + i, start, start + bins[i])
      start += bins[i]
    }
    return out
  }
  // oxlint-disable-next-line unicorn/no-array-sort -- Sorting a fresh typed array preserves the input.
  return new Float64Array(data).sort()
}

/**
 * Return the sum, or zero for empty input.
 *
 * 返回总和，输入为空时返回 0。
 *
 * @param n - Values to add, including repeated observations.
 *
 * 参与求和的数值，包括重复观测。
 */
export function sum(n: Sample): number {
  // Neumaier compensation recovers low bits lost when magnitudes differ.
  let r = 0,
    correction = 0
  for (let i = 0; i < n.length; i++) {
    const v = n[i],
      next = r + v
    correction += Math.abs(r) >= Math.abs(v) ? r - next + v : v - next + r
    r = next
  }
  if (Number.isFinite(r)) return r + correction
  if (Number.isNaN(r) || !n.every(Number.isFinite)) return r
  // A partial sum can overflow before later terms cancel it.
  const scale = 2 ** (Math.floor(Math.log2(n.length)) + 1)
  return sum(n.map((v) => v / scale)) * scale
}

/**
 * Return the arithmetic mean, or `NaN` for empty input.
 *
 * 返回算术平均值，输入为空时返回 `NaN`。
 *
 * @param data - Equally weighted observations. Remove missing values before calling.
 *
 * 各观测值权重相同，计算前请剔除缺失值。
 */
export function mean(data: Sample): number {
  // Rounding the mean of a constant column can introduce spurious variance.
  if (data.length && data.every((value) => value === data[0])) return data[0]
  const total = sum(data)
  if (Number.isFinite(total)) return total / data.length
  // The sum may overflow even when the mean is finite.
  const scaled = data.map((v) => v / data.length)
  return sum(scaled)
}

function midpoint(a: number, b: number) {
  const total = a + b
  return Number.isFinite(total) ? total / 2 : a / 2 + b / 2
}

/**
 * Return the median, averaging the two middle values for an even sample size.
 *
 * 返回中位数。样本量为偶数时，取中间两个值的平均值。
 *
 * @param data - A nonempty column of observations.
 *
 * 至少含一个观测值的数值列。
 *
 * @param sorted - Set to `true` only for ascending input.
 *
 * 仅当输入已按升序排列时设为 `true`。
 */
export function median(data: Sample, sorted = false): number {
  const n = data.length
  const a = sorted ? data : sortedCopy(data)
  const i = n >>> 1
  return n % 2 === 0 ? midpoint(a[i - 1], a[i]) : a[i]
}

/**
 * Interpolate linearly at zero-based index `q × (n − 1)` in the sorted sample.
 *
 * 将样本按升序排列，从 0 开始计数，在索引 `q × (n − 1)` 处线性插值求分位数。
 *
 * @param data - A nonempty column of observations.
 *
 * 至少含一个观测值的数值列。
 *
 * @param q - Probability in [0, 1].
 *
 * 取值范围为 [0, 1] 的概率。
 *
 * @param sorted - Set to `true` only for ascending input.
 *
 * 仅当输入已按升序排列时设为 `true`。
 */
export function quantile(data: Sample, q: number, sorted = false): number {
  const n = data.length
  const a = sorted ? data : sortedCopy(data)
  const i = Math.floor(q * (n - 1))
  const f = q * (n - 1) - i
  if (f === 0) return a[i]
  const low = a[i],
    high = a[i + 1]
  if (f === 0.5) return midpoint(low, high)
  // Subtracting endpoints of opposite signs can overflow.
  if (low < 0 && high > 0) return (1 - f) * low + f * high
  return f < 0.5 ? low + f * (high - low) : high - (1 - f) * (high - low)
}

/**
 * Return the minimum observation.
 *
 * 返回最小观测值。
 *
 * @param data - A nonempty column of observations.
 *
 * 至少含一个观测值的数值列。
 *
 * @param sorted - Set to `true` only for ascending input.
 *
 * 仅当输入已按升序排列时设为 `true`。
 *
 * @throws If the input is empty.
 *
 * 输入为空时抛出异常。
 */
export function min(data: number[], sorted = false): number {
  if (data.length === 0) {
    throw new Error('Cannot calculate min of an empty array')
  }
  if (sorted) {
    return data[0]
  }
  let r = data[0]
  for (let i = 1; i < data.length; i++) {
    if (data[i] < r) {
      r = data[i]
    }
  }
  return r
}

/**
 * Return the maximum observation.
 *
 * 返回最大观测值。
 *
 * @param data - A nonempty column of observations.
 *
 * 至少含一个观测值的数值列。
 *
 * @param sorted - Set to `true` only for ascending input.
 *
 * 仅当输入已按升序排列时设为 `true`。
 *
 * @throws If the input is empty.
 *
 * 输入为空时抛出异常。
 */
export function max(data: number[], sorted = false): number {
  if (data.length === 0) {
    throw new Error('Cannot calculate max of an empty array')
  }
  if (sorted) {
    return data[data.length - 1]
  }
  let r = data[0]
  for (let i = 1; i < data.length; i++) {
    if (data[i] > r) {
      r = data[i]
    }
  }
  return r
}

/**
 * Return the maximum minus the minimum.
 *
 * 返回极差，即最大值减去最小值。
 *
 * @param data - A nonempty column of observations.
 *
 * 至少含一个观测值的数值列。
 *
 * @param sorted - Set to `true` only for ascending input.
 *
 * 仅当输入已按升序排列时设为 `true`。
 *
 * @throws If the input is empty.
 *
 * 输入为空时抛出异常。
 */
export function range(data: number[], sorted = false): number {
  return max(data, sorted) - min(data, sorted)
}

/**
 * Sum the squared deviations from the mean.
 *
 * 计算离均差平方和。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 */
export function ss(data: Sample, _mean?: number): number {
  return _mean == null
    ? centeredSquares(data, data[0], meanOffset(data))
    : centeredSquares(data, 0, _mean)
}

/**
 * Sum the squared differences between paired observations.
 *
 * 计算配对观测值之差的平方和。
 *
 * @throws If the input lengths differ.
 *
 * 两列长度不一致时抛出异常。
 */
export function ssDiff(a: number[], b: number[]): number {
  const n = a.length
  if (n !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  let r = 0
  for (let i = 0; i < n; i++) {
    r += (a[i] - b[i]) ** 2
  }
  return r
}

/**
 * Sum the cross-products of paired deviations from each column’s mean.
 *
 * 计算两列配对观测值的离均差乘积之和。
 *
 * @param _mean - Precomputed means of `a` and `b`, in that order.
 *
 * 依次为 `a` 和 `b` 的预计算均值。
 *
 * @throws If the input lengths differ.
 *
 * 两列长度不一致时抛出异常。
 */
export function sp(a: Sample, b: Sample, _mean?: [number, number]): number {
  const n = a.length
  if (n !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  return _mean
    ? centeredProduct(a, b, 0, 0, ..._mean)
    : centeredProduct(a, b, a[0], b[0], meanOffset(a), meanOffset(b))
}

/**
 * Return the covariance of paired observations.
 *
 * 返回配对观测值的协方差。
 *
 * @param a - First column of paired observations. Sample covariance needs at least two pairs.
 *
 * 配对观测的第一列。计算样本协方差至少需要两对观测。
 *
 * @param b - A second column of the same length and in the same row order as `a`.
 *
 * 第二列观测值，长度和行序须与 `a` 一致。
 *
 * @param sample - Use divisor n − 1 by default or n if `false`.
 *
 * 默认以 n − 1 为分母，设为 `false` 时以 n 为分母。
 *
 * @param _mean - Precomputed means of `a` and `b`, in that order.
 *
 * 依次为 `a` 和 `b` 的预计算均值。
 *
 * @throws If the input lengths differ.
 *
 * 两列长度不一致时抛出异常。
 */
export function cov(a: number[], b: number[], sample = true, _mean?: [number, number]): number {
  const n = a.length
  if (n !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  return sp(a, b, _mean) / (n - (sample ? 1 : 0))
}

/**
 * Return kurtosis without a small-sample correction.
 *
 * 返回未经小样本校正的峰度。
 *
 * @param data - Observations with nonzero variance. A constant column gives `NaN`.
 *
 * 方差大于零的观测列。常数列返回 `NaN`。
 *
 * @param sample - Return excess kurtosis by default, or the fourth standardized moment if `false`.
 *
 * 默认返回超额峰度，设为 `false` 时返回四阶标准化矩。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 *
 * @see https://en.wikipedia.org/wiki/Kurtosis
 */
export function kurtosis(data: number[], sample = true, _mean?: number): number {
  return standardizedMoment(data, 4, _mean) - (sample ? 3 : 0)
}

/**
 * Return skewness as the third standardized moment.
 *
 * 返回偏度，即三阶标准化矩。
 *
 * @param data - Observations with nonzero variance. A constant column gives `NaN`.
 *
 * 方差大于零的观测列。常数列返回 `NaN`。
 *
 * @param _sample - Both settings give the same result.
 *
 * 该参数不影响结果。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 *
 * @see https://en.wikipedia.org/wiki/Skewness
 */
export function skewness(data: number[], _sample = true, _mean?: number): number {
  return standardizedMoment(data, 3, _mean)
}

/**
 * Return the variance.
 *
 * 返回方差。
 *
 * @param data - Use at least two observations for a sample or one for a population.
 *
 * 计算样本统计量至少需要两个观测值，计算总体统计量至少需要一个。
 *
 * @param sample - Use divisor n − 1 by default or n if `false`.
 *
 * 默认以 n − 1 为分母，设为 `false` 时以 n 为分母。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 */
export function vari(data: Sample, sample = true, _mean?: number): number {
  return spread(data, sample, _mean).variance
}

/**
 * Return the square root of the variance.
 *
 * 返回标准差，即方差的平方根。
 *
 * @param data - Use at least two observations for a sample or one for a population.
 *
 * 计算样本统计量至少需要两个观测值，计算总体统计量至少需要一个。
 *
 * @param sample - Use divisor n − 1 by default or n if `false`.
 *
 * 默认以 n − 1 为分母，设为 `false` 时以 n 为分母。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 */
export function std(data: Sample, sample = true, _mean?: number): number {
  return spread(data, sample, _mean).sd
}

/**
 * Return Pearson’s correlation, or `NaN` if either column is constant.
 *
 * 返回皮尔逊相关系数。任一列为常数时返回 `NaN`。
 *
 * @param a - First column of paired observations. Remove incomplete pairs from both columns.
 *
 * 配对观测的第一列。任一列有缺失值时，请从两列中删除对应行。
 *
 * @param b - A second column of the same length and in the same row order as `a`.
 *
 * 第二列观测值，长度和行序须与 `a` 一致。
 *
 * @param _mean - Precomputed means of `a` and `b`, in that order.
 *
 * 依次为 `a` 和 `b` 的预计算均值。
 *
 * @throws If the input lengths differ.
 *
 * 两列长度不一致时抛出异常。
 */
export function corr(a: number[], b: number[], _mean?: [number, number]): number {
  if (a.length !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  const ax = _mean ? 0 : a[0],
    bx = _mean ? 0 : b[0]
  const da = _mean?.[0] ?? meanOffset(a),
    db = _mean?.[1] ?? meanOffset(b)
  // Match the block size and summation order used for correlation matrices.
  let xx = 0,
    yy = 0,
    xy = 0
  for (let start = 0; start < a.length; start += 128) {
    let aa = 0,
      bb = 0,
      ab = 0
    const end = Math.min(start + 128, a.length)
    let i = start
    for (; i + 3 < end; i += 4) {
      const x0 = a[i] - ax - da,
        x1 = a[i + 1] - ax - da,
        x2 = a[i + 2] - ax - da,
        x3 = a[i + 3] - ax - da
      const y0 = b[i] - bx - db,
        y1 = b[i + 1] - bx - db,
        y2 = b[i + 2] - bx - db,
        y3 = b[i + 3] - bx - db
      aa += x0 * x0 + x1 * x1 + (x2 * x2 + x3 * x3)
      bb += y0 * y0 + y1 * y1 + (y2 * y2 + y3 * y3)
      ab += x0 * y0 + x1 * y1 + (x2 * y2 + x3 * y3)
    }
    for (; i < end; i++) {
      const x = a[i] - ax - da,
        y = b[i] - bx - db
      aa += x * x
      bb += y * y
      ab += x * y
    }
    xx += aa
    yy += bb
    xy += ab
  }
  const product = xx * yy
  if (xx >= MIN_NORMAL && yy >= MIN_NORMAL && Number.isFinite(xx) && Number.isFinite(yy)) {
    if (product >= MIN_NORMAL && Number.isFinite(product)) return xy / Math.sqrt(product)
    return xy / Math.sqrt(xx) / Math.sqrt(yy)
  }
  if (_mean) return NaN
  // Rescale if either sum of squares overflows or loses precision near zero.
  const x = scaleForCorrelation(a),
    y = scaleForCorrelation(b)
  return x && y ? corr(x, y) : NaN
}

/**
 * Return the smallest mode. Empty input or multiple observations with no repeats yield `undefined`.
 *
 * 返回并列众数中的最小值。输入为空或有多个观测且均不重复时返回 `undefined`。
 *
 * @param data - Observed values. Each distinct number is counted separately.
 *
 * 原始观测值，按不同数值分别计数。
 */
export function mode(data: number[]): number | undefined {
  const counts = new Map<number, number>()
  let highest = 0
  let result: number | undefined
  for (const value of data) {
    const frequency = (counts.get(value) ?? 0) + 1
    counts.set(value, frequency)
    if (
      frequency > highest ||
      (frequency === highest && (result === undefined || value < result))
    ) {
      highest = frequency
      result = value
    }
  }
  return data.length > 1 && highest === 1 ? undefined : result
}

/**
 * Return a new array of deviations from the chosen center.
 *
 * 返回各观测值减去指定中心值所得的新数组。
 *
 * @param data - Scores in the desired output order.
 *
 * 按所需输出顺序排列的原始分数。
 *
 * @param stat - Center on the mean (default) or median.
 *
 * 以均值（默认）或中位数为中心。
 *
 * @param abs - Return absolute deviations if `true`.
 *
 * 设为 `true` 时返回偏差的绝对值。
 *
 * @param _stat - Precomputed center overriding `stat`.
 *
 * 指定已算出的中心值，优先于 `stat`。
 */
export function centralize(
  data: number[],
  stat: 'mean' | 'median' = 'mean',
  abs = false,
  _stat?: number,
): number[] {
  // Nearby values subtract exactly. Keep their center relative to the origin so
  // rounding a large absolute mean or midpoint cannot erase the remaining offset.
  const first = data[0]
  const shift = _stat == null && data.every((v) => Math.abs(v - first) <= Math.abs(first) / 2)
  const r = shift ? data.map((v) => v - first) : data.slice()
  const c = _stat ?? (stat === 'mean' ? mean(r) : median(r))
  for (let i = 0; i < r.length; i++) {
    r[i] = abs ? Math.abs(r[i] - c) : r[i] - c
  }
  return r
}

/**
 * Return z-scores in a new array.
 *
 * 返回由标准分数组成的新数组。
 *
 * @param data - Raw scores in the desired output order. A constant column gives `NaN` scores with the default scaling.
 *
 * 按所需输出顺序排列的原始分数。默认按样本标准差标准化时，常数列的结果均为 `NaN`。
 *
 * @param sample - Use the sample SD by default, or the population SD if `false`.
 *
 * 默认使用样本标准差，设为 `false` 时使用总体标准差。
 *
 * @param abs - Return absolute z-scores if `true`.
 *
 * 设为 `true` 时返回标准分数的绝对值。
 *
 * @param _mean - Precomputed arithmetic mean.
 *
 * 预先计算的算术平均值。
 *
 * @param _std - Precomputed SD overriding `sample`.
 *
 * 指定已算出的标准差，优先于 `sample`。
 */
export function standardize(
  data: number[],
  sample = true,
  abs = false,
  _mean?: number,
  _std?: number,
): number[] {
  const r = centralize(data, 'mean', false, _mean)
  const s = _std ?? std(data, sample, _mean)
  for (let i = 0; i < r.length; i++) {
    r[i] = abs ? Math.abs(r[i] / s) : r[i] / s
  }
  return r
}
