import { tx } from '../../locale.ts'
import { mean, quantile, sp, ss } from '../base.ts'
import { bootstrapKernel } from '../kernels.ts'
import { resample } from '../parallel/resample.ts'
import { runSync } from '../parallel/sync.ts'
import { wasm } from '../wasm.ts'

function interval(values: Float64Array, alpha: number): [number, number] {
  values.sort()
  return [quantile(values, alpha / 2, true), quantile(values, 1 - alpha / 2, true)]
}

// If n * max(abs(value)) <= 2^13, each centered product scaled by n is
// at most 2^26 and the two-term determinants are exact in binary64.
function integerTask([x, m, y]: Int32Array[]) {
  const n = x.length
  function evaluate(rows: Uint32Array) {
    let sx = 0,
      sm = 0,
      sy = 0,
      xx = 0,
      mm = 0,
      xm = 0,
      xy = 0,
      my = 0
    for (let i = 0; i < n; i++) {
      const j = rows[i],
        a = x[j],
        b = m[j],
        c = y[j]
      sx += a
      sm += b
      sy += c
      xx += a * a
      mm += b * b
      xm += a * b
      xy += a * c
      my += b * c
    }
    xx = n * xx - sx * sx
    mm = n * mm - sm * sm
    xm = n * xm - sx * sm
    xy = n * xy - sx * sy
    my = n * my - sm * sy
    const det = xx * mm - xm * xm
    if (!(det > Number.EPSILON * n * xx * mm)) return
    const a = xm / xx,
      b = (my * xx - xy * xm) / det
    return [a, b, xy / xx, (xy * mm - my * xm) / det, a * b || 0]
  }
  return { evaluate, width: 5 }
}

// A near-zero path can decide whether the percentile interval includes zero.
// Recompute only those draws using a common power-of-two unit.
function refine(xs: Float64Array, ms: Float64Array, ys: Float64Array, unit: number) {
  function units(value: number) {
    const scaled = value / unit
    if (Number.isFinite(scaled)) return BigInt(scaled)
    // Split the division when the spread of exponents would overflow a double.
    const exponent = Math.floor(Math.log2(Math.abs(value))) - 53
    return BigInt(value / 2 ** exponent) << BigInt(exponent - Math.log2(unit))
  }
  let x = 0n,
    m = 0n,
    y = 0n,
    xx = 0n,
    mm = 0n,
    xm = 0n,
    xy = 0n,
    my = 0n
  for (let i = 0; i < xs.length; i++) {
    const a = units(xs[i]),
      b = units(ms[i]),
      c = units(ys[i])
    x += a
    m += b
    y += c
    xx += a * a
    mm += b * b
    xm += a * b
    xy += a * c
    my += b * c
  }
  const n = BigInt(xs.length)
  xx = n * xx - x * x
  mm = n * mm - m * m
  xm = n * xm - x * m
  xy = n * xy - x * y
  my = n * my - m * y
  const det = xx * mm - xm * xm
  if (det <= 0n) return
  const b = my * xx - xy * xm
  return [
    ratio(xm, xx),
    ratio(b, det),
    ratio(xy, xx),
    ratio(xy * mm - my * xm, det),
    ratio(xm * b, xx * det),
  ]
}

function ratio(numerator: bigint, denominator: bigint): number {
  if (!numerator) return 0
  if (numerator < 0n) return -ratio(-numerator, denominator)
  // Divide before converting the potentially very large integers to doubles.
  const exponent = numerator.toString(2).length - denominator.toString(2).length
  const scaled = (numerator << BigInt(64 - exponent)) / denominator
  const half = Math.floor(exponent / 2)
  return (Number(scaled) / 2 ** 64) * 2 ** half * 2 ** (exponent - half)
}

/**
 * Resample complete rows to estimate percentile intervals for the paths and indirect effect.
 *
 * 按完整行重抽样，用百分位法估计路径系数和间接效应的置信区间。
 *
 * @param times - Required number of valid resamples.
 *
 * 所需的有效重抽样次数。
 *
 * @param alpha - Total probability in both tails, strictly between 0 and 1.
 *
 * 两侧尾部概率之和，须大于 0 且小于 1。
 *
 * @param random - Generator of uniform draws in `[0, 1)`.
 *
 * 生成 `[0, 1)` 上均匀随机数的函数。
 *
 * @returns Lower and upper bounds for a, b, c, c′ and ab.
 *
 * 路径系数 a、b、c、c′ 和间接效应 ab 的区间上下限。
 *
 * @throws If fewer than `times` samples are estimable in `3 * times` attempts.
 *
 * 在 `3 * times` 次尝试中可估计的样本不足 `times` 个时抛出错误。
 */
export function mediationBootstrap(
  x: number[],
  m: number[],
  y: number[],
  times: number,
  alpha: number,
  random = Math.random,
) {
  return runSync(simplePlan(x, m, y, times, alpha, random))
}

export function simpleTask(columns: number[][]) {
  const [x, m, y] = columns
  const n = x.length
  let smallest = Infinity,
    largest = 0
  for (const values of columns) {
    for (let i = 0; i < n; i++) {
      const magnitude = Math.abs(values[i])
      if (magnitude) smallest = Math.min(smallest, magnitude)
      largest = Math.max(largest, magnitude)
    }
  }
  // Common binary scaling preserves the slopes and allows exact half-point scores.
  const scale = 2 ** Math.max(-1074, Math.ceil(Math.log2(largest) + Math.log2(n) - 13))
  if (
    scale <= smallest &&
    (largest / scale) * n <= 8192 &&
    columns.every((v) => v.every((a) => Number.isInteger(a / scale)))
  )
    return integerTask(columns.map((v) => Int32Array.from(v, (a) => a / scale)))
  const unit = 2 ** Math.max(-1074, Math.floor(Math.log2(smallest)) - 53)
  let low = y[0],
    high = y[0]
  for (const value of y) {
    low = Math.min(low, value)
    high = Math.max(high, value)
  }
  // Bound the centered norm of Y for every draw without an extra pass per sample.
  const yNorm = (Math.sqrt(n) * (high - low)) / 2
  const tolerance = (64 + Math.ceil(n / 128)) * Number.EPSILON
  const w = wasm(bootstrapKernel, 3 * n * 8, 'average', 'cross')
  function column(i: number) {
    return w ? new Float64Array(w.memory.buffer, w.base + i * n * 8, n) : new Float64Array(n)
  }
  const xs = column(0),
    ms = column(1),
    ys = column(2)
  function average(values: Float64Array) {
    const value = w?.average(values.byteOffset, n)
    return value !== undefined && Number.isFinite(value) ? value : mean(values)
  }
  function product(left: Float64Array, right: Float64Array, lm: number, rm: number) {
    if (w) return w.cross(left.byteOffset, right.byteOffset, n, lm, rm)
    return left === right ? ss(left, lm) : sp(left, right, [lm, rm])
  }

  function evaluate(rows: Uint32Array) {
    for (let i = 0; i < n; i++) {
      const index = rows[i]
      xs[i] = x[index]
      ms[i] = m[index]
      ys[i] = y[index]
    }
    const xm = average(xs),
      mm = average(ms),
      ym = average(ys)
    const xx = product(xs, xs, xm, xm),
      mm2 = product(ms, ms, mm, mm)
    const mx = product(xs, ms, xm, mm)
    const xy = product(xs, ys, xm, ym)
    const my = product(ms, ys, mm, ym)
    const determinant = xx * mm2 - mx * mx
    if (!(determinant > Number.EPSILON * n * xx * mm2)) return
    const aPath = mx / xx
    const numerator = my * xx - xy * mx
    const bPath = numerator / determinant

    const total = xy / xx,
      indirect = aPath * bPath
    const direct = total - indirect
    const xNorm = Math.sqrt(xx),
      mNorm = Math.sqrt(mm2)
    if (
      Math.abs(mx) <= tolerance * xNorm * mNorm ||
      Math.abs(xy) <= tolerance * xNorm * yNorm ||
      Math.abs(numerator) <= tolerance * xx * mNorm * yNorm ||
      Math.abs(direct) * determinant <= tolerance * mm2 * xNorm * yNorm
    )
      return refine(xs, ms, ys, unit)
    return [aPath, bPath, total, direct, indirect]
  }
  return { evaluate, width: 5 }
}

export function* simplePlan(
  x: number[],
  m: number[],
  y: number[],
  times: number,
  alpha: number,
  random: () => number,
) {
  const n = x.length
  if (n < 4 || m.length !== n || y.length !== n)
    throw new Error(
      tx('中介模型至少需要四行完整的配对数据', 'Mediation requires at least four complete cases'),
    )
  if (!Number.isInteger(times) || times < 1 || !(alpha > 0 && alpha < 1))
    throw new Error(
      tx('无效的抽样次数或显著性水平', 'Invalid number of draws or significance level'),
    )
  const a = new Float64Array(times),
    b = new Float64Array(times),
    c = new Float64Array(times),
    cPrime = new Float64Array(times),
    ab = new Float64Array(times)

  const columns = [x, m, y]
  const { evaluate } = simpleTask(columns)
  function sample(rows: Uint32Array) {
    for (let i = 0; i < n; i++) rows[i] = Math.floor(random() * n)
  }
  const { used } = yield* resample(
    { kind: 'simple', columns },
    evaluate,
    sample,
    [a, b, c, cPrime, ab],
    3 * times,
  )
  if (used < times)
    throw new Error(
      tx(
        '可估计的重抽样不足，请检查变量变异和共线性',
        'Too few valid bootstrap samples. Check variation and collinearity',
      ),
    )
  return {
    a: interval(a, alpha),
    b: interval(b, alpha),
    c: interval(c, alpha),
    cPrime: interval(cPrime, alpha),
    ab: interval(ab, alpha),
  }
}
