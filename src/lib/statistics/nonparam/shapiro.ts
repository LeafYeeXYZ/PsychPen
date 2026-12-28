import { tx } from '../../locale.ts'
import { sortedCopy } from '../base.ts'
import { p2z, z2p } from '../distribution/z.ts'

// Royston AS 181 / R94，系数参照 R stats 的 swilk.c（R Core Team，GPL-2.0-or-later）。
// 只存对称权重的正半边。前一或两项采用小样本修正，余项统一缩放至单位长度。
function weights(n: number) {
  const a = new Float64Array(Math.floor(n / 2))
  let ss = 0
  for (let i = 0; i < a.length; i++) {
    const p = (i + 0.625) / (n + 0.25)
    const z = p2z(p)
    // 一次牛顿迭代消除分位数初值的舍入误差。
    a[i] = -z + (z2p(z) - p) * Math.sqrt(2 * Math.PI) * Math.exp((z * z) / 2)
    ss += 2 * a[i] ** 2
  }
  const norm = Math.sqrt(ss)
  const t = 1 / Math.sqrt(n)
  const c1 = t * (0.221157 + t * (-0.147981 + t * (-2.07119 + t * (4.434685 - 2.706056 * t))))
  const c2 = t * (0.042981 + t * (-0.293762 + t * (-1.752461 + t * (5.682633 - 3.582633 * t))))
  const count = n > 5 ? 2 : 1
  let remaining = 1
  for (let i = 0; i < count; i++) {
    ss -= 2 * a[i] ** 2
    a[i] = a[i] / norm + (i ? c2 : c1)
    remaining -= 2 * a[i] ** 2
  }
  const scale = Math.sqrt(remaining / ss)
  for (let i = count; i < a.length; i++) a[i] *= scale
  return a
}

function probability(n: number, logLoss: number) {
  if (n <= 11) {
    const delta = 0.459 * n - 2.273 - logLoss
    if (delta <= 0) return 1e-99
    const mean = 0.544 + n * (-0.39978 + n * (0.025054 - 0.0006714 * n))
    const sd = Math.exp(1.3822 + n * (-0.77857 + n * (0.062767 - 0.0020322 * n)))
    return z2p((mean + Math.log(delta)) / sd)
  }
  const t = Math.log(n)
  const mean = -1.5861 + t * (-0.31082 + t * (-0.083751 + 0.0038915 * t))
  const sd = Math.exp(-0.4803 + t * (-0.082676 + 0.0030302 * t))
  return z2p((mean - logLoss) / sd)
}

/** 同一次报告中相邻的等长样本复用权重，不缓存样本数据。 */
export function shapiroWilk() {
  let size = 0
  let a: Float64Array
  return (sample: number[]) => {
    const n = sample.length
    if (n < 3 || n > 5000)
      throw new Error(
        tx(
          '每组或每列须有 3 至 5000 个有效值',
          'Each group or variable needs 3–5,000 valid values',
        ),
      )
    const x = sortedCopy(sample)
    const low = x[0],
      high = x[n - 1],
      span = high - low
    if (!(span > 0))
      throw new Error(
        tx('每组或每列须存在变异', 'Each group or variable needs at least two distinct values'),
      )
    let sum = 0
    for (let i = 0; i < n; i++) {
      x[i] = Number.isFinite(span)
        ? (x[i] - low) / span
        : (x[i] / 2 - low / 2) / (high / 2 - low / 2)
      sum += x[i]
    }
    if (n === 3) {
      const d = Math.abs(2 * x[1] - 1) / Math.sqrt(3)
      return { w: 1 / (1 + d * d), p: Math.max(0, 1 - (6 * Math.atan(d)) / Math.PI) }
    }
    if (size !== n) {
      a = weights(n)
      size = n
    }
    let dot = 0,
      ss = 0
    for (let i = 0; i < n; i++) ss += (x[i] - sum / n) ** 2
    for (let i = 0; i < a.length; i++) dot += a[i] * (x[n - 1 - i] - x[i])
    const length = Math.sqrt(ss)
    const loss = Math.max(0, ((length - dot) * (length + dot)) / ss)
    return { w: 1 - loss, p: probability(n, Math.log(loss)) }
  }
}
