import { mean, median, quantile, sp, ss } from '../base.ts'
import { sort } from '../sort.ts'

/**
 * Bootstrap sampling
 *
 * Bootstrap 抽样
 * @param data data to be sampled
 * @param B sampling times
 * @returns bootstrap samples
 * @example
 * ```typescript

 * bootstrapSample([1, 2, 3], 3)
 * // maybe [[1, 2, 2], [3, 3, 3], [1, 1, 3]]
 */
export function bootstrapSample<T>(data: T[], B: number): T[][] {
  const samples: T[][] = Array.from({ length: B }, () => [])
  const n = data.length
  for (let i = 0; i < B; i++) {
    for (let j = 0; j < n; j++) {
      const r = Math.floor(Math.random() * n)
      samples[i].push(data[r])
    }
  }
  return samples
}

/**
 * Bootstrap statistic
 * @description mean: mean
 * @description median: median
 * @description ab: mediation effect
 */
export type BootstrapStat = 'mean' | 'median' | 'ab'

/**
 * Bootstrap test (calculate the confidence interval of mean)
 *
 * 非参数 Bootstrap 检验 (计算均值的置信区间)
 * @param stat 'mean'
 * @param B sampling times
 * @param a signifiance level
 * @param args data to be sampled
 * @returns confidence interval
 * @example
 * ```typescript

 * bootstrapTest('mean', 1000, 0.05, [1, 2, 3])
 * ```
 * @throws {Error} at least one argument is needed
 */
export function bootstrapTest(
  stat: 'mean',
  B: number,
  a: number,
  ...args: [number[]]
): [number, number]
/**
 * Bootstrap test (calculate the confidence interval of median)
 *
 * 非参数 Bootstrap 检验 (计算中位数的置信区间)
 * @param stat 'median'
 * @param B sampling times
 * @param a signifiance level
 * @param args data to be sampled
 * @returns confidence interval
 * @example
 * ```typescript

 * bootstrapTest('median', 1000, 0.05, [1, 2, 3])
 * ```
 * @throws {Error} at least one argument is needed
 */
export function bootstrapTest(
  stat: 'median',
  B: number,
  a: number,
  ...args: [number[]]
): [number, number]
/**
 * Bootstrap test (calculate the confidence interval of the simple mediation effect)
 *
 * 非参数 Bootstrap 检验 (计算简单中介效应的置信区间)
 * @param stat 'ab'
 * @param B sampling times
 * @param a signifiance level
 * @param args datas to be sampled and calculated
 * @returns confidence interval
 * @example
 * ```typescript

 * bootstrapTest('ab', 1000, 0.05, [1, 2, 3], [4, 5, 6], [7, 8, 9])
 * ```
 * @throws {Error} at least one argument is needed
 * @throws {Error} calculate ab needs three arguments
 * @throws {Error} the length of x, m and y must be the same
 */
export function bootstrapTest(
  stat: 'ab',
  B: number,
  a: number,
  ...args: [number[], number[], number[]]
): [number, number]
/**
 * Bootstrap test (calculate the confidence interval of the statistic)
 *
 * 非参数 Bootstrap 检验 (计算统计量的置信区间)
 * @param stat a function to calculate the statistic
 * @param B sampling times
 * @param a signifiance level
 * @param args datas to be sampled and calculated
 * @returns confidence interval
 * @example
 * ```typescript

 * bootstrapTest((...args) => args[0] * args[1], 1000, 0.05, [1, 2, 3], [4, 5, 6])
 * ```
 * @throws {Error} at least one argument is needed
 */
export function bootstrapTest(
  stat: (...args: number[][]) => number,
  B: number,
  a: number,
  ...args: number[][]
): [number, number]
export function bootstrapTest(
  stat: BootstrapStat | ((...args: number[][]) => number),
  B: number,
  a: number,
  ...args: number[][]
): [number, number] {
  if (args.length === 0) {
    throw new Error('at least one argument is needed')
  }
  if (stat === 'ab') {
    if (args.length !== 3) throw new Error('calculate ab needs three arguments')
    return mediationBootstrap(args[0], args[1], args[2], B, a).ab
  }
  if (!Number.isInteger(B) || B < 1 || !(a > 0 && a < 1))
    throw new Error('无效的抽样次数或显著性水平')
  const statistic = Array.from({ length: B }, () => {
    if (typeof stat === 'function') return stat(...args.map((arg) => bootstrapSample(arg, 1)[0]))
    const sample = bootstrapSample(args[0], 1)[0]
    return stat === 'mean' ? mean(sample) : median(sample)
  })
  return interval(statistic, a)
}

function interval(values: number[], alpha: number): [number, number] {
  const sorted = sort(values)
  return [quantile(sorted, alpha / 2, true), quantile(sorted, 1 - alpha / 2, true)]
}

/** 成对重抽一次只保留一份样本，用中心化的交叉乘积计算 OLS 系数。 */
export function mediationBootstrap(
  x: number[],
  m: number[],
  y: number[],
  times: number,
  alpha: number,
  random = Math.random,
) {
  const n = x.length
  if (n < 4 || m.length !== n || y.length !== n)
    throw new Error('中介模型至少需要四行完整的配对数据')
  if (!Number.isInteger(times) || times < 1 || !(alpha > 0 && alpha < 1))
    throw new Error('无效的抽样次数或显著性水平')
  const a: number[] = [],
    b: number[] = [],
    c: number[] = [],
    cPrime: number[] = [],
    ab: number[] = []
  const xs = Array<number>(n),
    ms = Array<number>(n),
    ys = Array<number>(n)
  for (let attempt = 0; a.length < times; attempt++) {
    // 常数列或完全共线的重抽样没有唯一解，仅对这类样本重新抽取。
    if (attempt >= times * 3) throw new Error('可估计的重抽样不足，请检查变量变异和共线性')
    for (let i = 0; i < n; i++) {
      const index = Math.floor(random() * n)
      xs[i] = x[index]
      ms[i] = m[index]
      ys[i] = y[index]
    }
    const xm = mean(xs),
      mm = mean(ms),
      ym = mean(ys)
    const xx = ss(xs, xm),
      mm2 = ss(ms, mm)
    const mx = sp(xs, ms, [xm, mm])
    const xy = sp(xs, ys, [xm, ym])
    const my = sp(ms, ys, [mm, ym])
    const determinant = xx * mm2 - mx * mx
    if (!(determinant > Number.EPSILON * n * xx * mm2)) continue
    const aPath = mx / xx
    const bPath = (my * xx - xy * mx) / determinant
    a.push(aPath)
    b.push(bPath)
    c.push(xy / xx)
    ab.push(aPath * bPath)
    cPrime.push(xy / xx - aPath * bPath)
  }
  return {
    a: interval(a, alpha),
    b: interval(b, alpha),
    c: interval(c, alpha),
    cPrime: interval(cPrime, alpha),
    ab: interval(ab, alpha),
  }
}
