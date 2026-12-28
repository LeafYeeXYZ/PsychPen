/** @inline */
type Sample = number[] | Float64Array

export function sortedCopy(data: Sample) {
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
  let r = 0
  for (let i = 0; i < n.length; i++) {
    r += n[i]
  }
  return r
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
  return sum(data) / data.length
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
  const a = sorted ? data : data.toSorted((x, y) => x - y)
  if (n % 2 === 0) {
    return (a[n >> 1] + a[(n >> 1) - 1]) / 2
  }
  return a[n >> 1]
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
  const a = sorted ? data : data.toSorted((x, y) => x - y)
  const i = Math.floor(q * (n - 1))
  const f = q * (n - 1) - i
  return f === 0 ? a[i] : a[i] + f * (a[i + 1] - a[i])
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
  const m = _mean ?? mean(data)
  let r = 0
  for (let i = 0; i < data.length; i++) {
    r += (data[i] - m) ** 2
  }
  return r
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
  const m = _mean ?? [mean(a), mean(b)]
  let r = 0
  for (let i = 0; i < n; i++) {
    r += (a[i] - m[0]) * (b[i] - m[1])
  }
  return r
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
  const n = data.length
  const m = _mean ?? mean(data)
  if (sample) {
    let rT = 0
    let rB = 0
    for (let i = 0; i < n; i++) {
      rT += (data[i] - m) ** 4
      rB += (data[i] - m) ** 2
    }
    rT /= n
    rB /= n
    return rT / rB ** 2 - 3
  }
  const s = std(data, false, m)
  let r = 0
  for (let i = 0; i < n; i++) {
    r += ((data[i] - m) / s) ** 4
  }
  return r / n
}

/**
 * Calculate the skewness of numbers
 *
 * 计算数组所有元素的偏度
 * @param data numbers
 * @param sample whether to calculate the sample skewness (default is true)
 * @param _mean mean if already calculated
 * @returns skewness of numbers
 * @example
 * ```typescript

 * console.log(skewness([1, 2, 3, 4, 5]))
 * ```
 * @see https://en.wikipedia.org/wiki/Skewness
 */
export function skewness(data: number[], sample = true, _mean?: number): number {
  const n = data.length
  const m = _mean ?? mean(data)
  if (sample) {
    let rT = 0
    let rB = 0
    for (let i = 0; i < n; i++) {
      rT += (data[i] - m) ** 3
      rB += (data[i] - m) ** 2
    }
    rT /= n
    rB /= n
    return rT / rB ** 1.5
  }
  const s = std(data, false, m)
  let r = 0
  for (let i = 0; i < n; i++) {
    r += ((data[i] - m) / s) ** 3
  }
  return r / n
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
  return ss(data, _mean) / (data.length - (sample ? 1 : 0))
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
  return Math.sqrt(vari(data, sample, _mean))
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
  const m = _mean ?? [mean(a), mean(b)]
  return sp(a, b, m) / Math.sqrt(ss(a, m[0]) * ss(b, m[1]))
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
