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

/** @inline */
type Sample = number[] | Float64Array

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
  // oxlint-disable-next-line unicorn/no-array-sort -- 数值缓冲区按数值原地排序，输入保持原顺序。
  return new Float64Array(data).sort()
}

/**
 * Sum all values
 *
 * 计算数组所有元素的和
 * @param n numbers
 * @returns sum of numbers
 * @example
 * ```typescript

 * console.log(sum([1, 2, 3, 4, 5])) // 15
 * ```
 */
export function sum(n: Sample): number {
  // Neumaier 补偿求和，保留不同量级的数相加时丢失的低位。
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
  // 部分和可能先溢出，后续异号观测又使总和回到可表示的范围。
  const scale = 2 ** (Math.floor(Math.log2(n.length)) + 1)
  return sum(n.map((v) => v / scale)) * scale
}

/**
 * Calculate the mean of numbers
 *
 * 计算数组所有元素的平均值
 * @param data numbers
 * @returns mean of numbers
 * @example
 * ```typescript

 * console.log(mean([1, 2, 3, 4, 5])) // 3
 * ```
 */
export function mean(data: Sample): number {
  // 重复累加 0.1 等小数会产生舍入误差，使常数列被误判为有变异。
  if (data.length && data.every((value) => value === data[0])) return data[0]
  const total = sum(data)
  if (Number.isFinite(total)) return total / data.length
  // 有限观测的和可能溢出，而均值仍然有限。
  const scaled = data.map((v) => v / data.length)
  return sum(scaled)
}

function midpoint(a: number, b: number) {
  const total = a + b
  return Number.isFinite(total) ? total / 2 : a / 2 + b / 2
}

/**
 * Calculate the median of numbers
 * if the length of numbers is even, return the average of the two middle numbers
 *
 * 计算数组所有元素的中位数
 * 如果数组长度为偶数，则返回中间两个数的平均值
 * @param data numbers
 * @param sorted whether the numbers are sorted by ascending order (default is false)
 * @returns median of numbers
 * @example
 * ```typescript

 * console.log(median([1, 2, 3, 4, 5])) // 3
 * ```
 */
export function median(data: Sample, sorted = false): number {
  const n = data.length
  const a = sorted ? data : sortedCopy(data)
  const i = n >>> 1
  return n % 2 === 0 ? midpoint(a[i - 1], a[i]) : a[i]
}

/**
 * Calculate the quantile of numbers (interpolation method)
 *
 * 计算数组的分位数 (插值法)
 * @param data numbers
 * @param q quantile (0-1)
 * @param sorted whether the numbers are sorted by ascending order (default is false)
 * @returns quantile of numbers
 * @example
 * ```typescript

 * console.log(quantile([1, 2, 3, 4, 5], 0.5)) // 3
 * ```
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
  // 异号端点的间距可能溢出，直接加权可保留有限的分位数。
  if (low < 0 && high > 0) return (1 - f) * low + f * high
  return f < 0.5 ? low + f * (high - low) : high - (1 - f) * (high - low)
}

/**
 * Calculate the minimum value of numbers
 *
 * 计算数组所有元素的最小值
 * @param data numbers
 * @param sorted whether the numbers are sorted by ascending order (default is false)
 * @returns minimum value of numbers
 * @example
 * ```typescript

 * console.log(min([1, 2, 3, 4, 5])) // 1
 * ```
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
 * Calculate the maximum value of numbers
 *
 * 计算数组所有元素的最大值
 * @param data numbers
 * @param sorted whether the numbers are sorted by ascending order (default is false)
 * @returns maximum value of numbers
 * @example
 * ```typescript

 * console.log(max([1, 2, 3, 4, 5])) // 5
 * ```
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
 * Calculate the range of numbers
 *
 * 计算数组所有元素的极差
 * @param data numbers
 * @param sorted whether the numbers are sorted by ascending order (default is false)
 * @returns range of numbers
 * @example
 * ```typescript

 * console.log(range([1, 2, 3, 4, 5])) // 4
 * ```
 */
export function range(data: number[], sorted = false): number {
  return max(data, sorted) - min(data, sorted)
}

/**
 * Calculate the sum of squares (SS) of numbers
 *
 * 计算数组所有元素的平方和 (SS)
 * @param data numbers
 * @param _mean mean if already calculated
 * @returns sum of squares
 * @example
 * ```typescript

 * console.log(ss([1, 2, 3, 4, 5])) // 10
 * ```
 */
export function ss(data: Sample, _mean?: number): number {
  return _mean == null
    ? centeredSquares(data, data[0], meanOffset(data))
    : centeredSquares(data, 0, _mean)
}

/**
 * Calculate the sum of squares of the array difference
 *
 * 计算数组差的平方和
 * @param a array a
 * @param b array b
 * @returns sum of squares of the array difference
 * @example
 * ```typescript

 * console.log(ssDiff([1, 2, 3], [4, 5, 6])) // 27
 * ```
 * @throws {Error} the length of a and b must be the same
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
 * Calculate the sum of the product of two centered arrays (SP)
 *
 * 计算两个数组的的中心化乘积和 (SP)
 * @param a array a
 * @param b array b
 * @param _mean mean if already calculated
 * @returns sum of the product of two centered arrays
 * @example
 * ```typescript

 * console.log(sp([1, 2, 3], [4, 5, 6])) // 2
 * ```
 * @throws {Error} the length of a and b must be the same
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
 * Calculate the covariance of two arrays
 *
 * 计算两个数组的协方差
 * @param a array a
 * @param b array b
 * @param sample whether to calculate the sample covariance (default is true)
 * @param _mean mean if already calculated
 * @returns covariance of two arrays
 * @example
 * ```typescript

 * console.log(cov([1, 2, 3], [4, 5, 6])) // 1
 * ```
 * @throws {Error} the length of a and b must be the same
 */
export function cov(a: number[], b: number[], sample = true, _mean?: [number, number]): number {
  const n = a.length
  if (n !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  return sp(a, b, _mean) / (n - (sample ? 1 : 0))
}

/**
 * Calculate the kurtosis of numbers
 *
 * 计算数组所有元素的峰度
 * @param data numbers
 * @param sample whether to calculate the sample kurtosis (default is true)
 * @param _mean mean if already calculated
 * @returns kurtosis of numbers
 * @example
 * ```typescript

 * console.log(kurtosis([1, 2, 3, 4, 5]))
 * ```
 * @see https://en.wikipedia.org/wiki/Kurtosis
 */
export function kurtosis(data: number[], sample = true, _mean?: number): number {
  return standardizedMoment(data, 4, _mean) - (sample ? 3 : 0)
}

/**
 * Calculate the skewness of numbers
 *
 * 计算数组所有元素的偏度
 * @param data numbers
 * @param _sample Both modes use the third standardized moment.
 * @param _mean mean if already calculated
 * @returns skewness of numbers
 * @example
 * ```typescript

 * console.log(skewness([1, 2, 3, 4, 5]))
 * ```
 * @see https://en.wikipedia.org/wiki/Skewness
 */
export function skewness(data: number[], _sample = true, _mean?: number): number {
  return standardizedMoment(data, 3, _mean)
}

/**
 * Calculate the variance of numbers
 *
 * 计算数组所有元素的方差
 * @param data numbers
 * @param sample whether to calculate the sample variance (default is true)
 * @param _mean mean if already calculated
 * @returns variance of numbers
 * @example
 * ```typescript

 * console.log(vari([1, 2, 3, 4, 5])) // 2.5
 * ```
 */
export function vari(data: Sample, sample = true, _mean?: number): number {
  return spread(data, sample, _mean).variance
}

/**
 * Calculate the standard deviation of numbers
 *
 * 计算数组所有元素的标准差
 * @param data numbers
 * @param sample whether to calculate the sample standard deviation (default is true)
 * @param _mean mean if already calculated
 * @returns standard deviation of numbers
 * @example
 * ```typescript

 * console.log(std([1, 2, 3, 4, 5])) // 1.581...
 * ```
 */
export function std(data: Sample, sample = true, _mean?: number): number {
  return spread(data, sample, _mean).sd
}

/**
 * Calculate the correlation coefficient of two arrays
 *
 * 计算两个数组的相关系数
 * @param a array a
 * @param b array b
 * @param _mean mean if already calculated
 * @returns correlation coefficient of two arrays
 * @example
 * ```typescript

 * console.log(corr([1, 2, 3], [4, 5, 6])) // 1
 * ```
 * @throws {Error} the length of a and b must be the same
 */
export function corr(a: number[], b: number[], _mean?: [number, number]): number {
  if (a.length !== b.length) {
    throw new Error('the length of a and b must be the same')
  }
  const ax = _mean ? 0 : a[0],
    bx = _mean ? 0 : b[0]
  const da = _mean?.[0] ?? meanOffset(a),
    db = _mean?.[1] ?? meanOffset(b)
  // 一次读取同时算平方和与交叉积。分块和两两相加顺序与相关矩阵一致。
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
  // 单列平方和本身溢出或下溢时，在标准化后的量纲上重算。
  const x = scaleForCorrelation(a),
    y = scaleForCorrelation(b)
  return x && y ? corr(x, y) : NaN
}

/**
 * 数值列使用最小的并列众数，多个观测均只出现一次时没有众数。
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
 * Centralize the array. This function does not change the original array.
 *
 * 中心化数组. 此函数不改变原数组.
 * @param data numbers
 * @param stat statistics to refer to (default is mean)
 * @param abs whether to absolute the centralized array (default is false)
 * @param _stat statistics if already calculated
 * @returns centralized array
 * @example
 * ```typescript

 * console.log(centralize([1, 2, 3, 4, 5])) // [-2, -1, 0, 1, 2]
 * ```
 */
export function centralize(
  data: number[],
  stat: 'mean' | 'median' = 'mean',
  abs = false,
  _stat?: number,
): number[] {
  const r: number[] = []
  const c = _stat ?? (stat === 'mean' ? mean(data) : median(data))
  for (let i = 0; i < data.length; i++) {
    r.push(abs ? Math.abs(data[i] - c) : data[i] - c)
  }
  return r
}

/**
 * Standardize the array. This function does not change the original array.
 *
 * 标准化数组. 此函数不改变原数组.
 * @param data numbers
 * @param sample whether to calculate the sample standard deviation (default is true)
 * @param abs whether to absolute the standardized array (default is false)
 * @param _mean mean if already calculated
 * @param _std standard deviation if already calculated
 * @returns standardized array
 * @example
 * ```typescript

 * console.log(standardize([1, 2, 3, 4, 5], false, true)) // [1.264..., 0.632..., 0, 0.632..., 1.264...]
 * ```
 */
export function standardize(
  data: number[],
  sample = true,
  abs = false,
  _mean?: number,
  _std?: number,
): number[] {
  const r: number[] = []
  const m = _mean ?? mean(data)
  const s = _std ?? std(data, sample, m)
  for (let i = 0; i < data.length; i++) {
    r.push(abs ? Math.abs((data[i] - m) / s) : (data[i] - m) / s)
  }
  return r
}
