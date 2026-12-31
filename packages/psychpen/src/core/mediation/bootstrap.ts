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

export function simpleTask([x, m, y]: number[][]) {
  const n = x.length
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
    const bPath = (my * xx - xy * mx) / determinant

    const total = xy / xx,
      indirect = aPath * bPath
    return [aPath, bPath, total, total - indirect, indirect]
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
