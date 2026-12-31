import { tx } from '../../locale.ts'
import { mean, quantile, sp, ss } from '../base.ts'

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
  const xs = Array<number>(n),
    ms = Array<number>(n),
    ys = Array<number>(n)
  let count = 0
  for (let attempt = 0; count < times; attempt++) {
    // Limit retries when resampling repeatedly produces a singular design.
    if (attempt >= times * 3)
      throw new Error(
        tx(
          '可估计的重抽样不足，请检查变量变异和共线性',
          'Too few valid bootstrap samples. Check variation and collinearity',
        ),
      )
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
    a[count] = aPath
    b[count] = bPath
    c[count] = xy / xx
    ab[count] = aPath * bPath
    cPrime[count] = c[count] - ab[count]
    count++
  }
  return {
    a: interval(a, alpha),
    b: interval(b, alpha),
    c: interval(c, alpha),
    cPrime: interval(cPrime, alpha),
    ab: interval(ab, alpha),
  }
}
