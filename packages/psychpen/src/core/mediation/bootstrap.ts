import { tx } from '../../locale.ts'
import { mean, quantile, sp, ss } from '../base.ts'

function interval(values: Float64Array, alpha: number): [number, number] {
  // 这些抽样结果仅用于计算区间，可就地排序。
  values.sort()
  return [quantile(values, alpha / 2, true), quantile(values, 1 - alpha / 2, true)]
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
    // 常数列或完全共线的重抽样没有唯一解，仅对这类样本重新抽取。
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
