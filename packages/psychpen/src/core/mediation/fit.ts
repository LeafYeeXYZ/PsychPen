import { tx } from '../../locale.ts'
import { quantile, sortedCopy, ss, std } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { t2p } from '../distribution/index.ts'
import { reflect, solveUpper } from '../qr.ts'

/**
 * Input columns and resampling settings for conditional indirect effects.
 *
 * 估计条件间接效应所用的数据列与重抽样设置。
 */
export type Bootstrap = {
  /**
   * Aligned columns in order of X, mediator M, outcome Y, moderator W and optional controls.
   *
   * 按 X、中介变量 M、因变量 Y、调节变量 W 和可选控制变量的顺序传入各列，行须对齐。
   */
  columns: Float64Array[]
  /**
   * Number of bootstrap draws. At least 90% must yield valid estimates.
   *
   * 重抽样次数。至少 90% 的样本须能得到有效估计。
   */
  B: number
  /**
   * Random seed for resampling rows.
   *
   * 按行重抽样的随机种子。
   */
  seed: number
}

/**
 * Report progress as the number of completed draws and the target count.
 *
 * 报告已完成的重抽样次数和目标次数。
 *
 * @inline
 */
export type Progress = (step: number, total: number) => void

// Shift before centering to preserve small differences on a large baseline.
export function center(source: Float64Array, target: Float64Array, rows?: Uint32Array) {
  const n = target.length
  const origin = source[rows ? rows[0] : 0]
  let sum = 0,
    correction = 0
  for (let i = 0; i < n;) {
    const stop = Math.min(i + 16, n)
    let chunk = 0
    for (; i < stop; i++) {
      const v = source[rows ? rows[i] : i] - origin
      target[i] = v
      chunk += v
    }
    const value = chunk - correction
    const next = sum + value
    correction = next - sum - value
    sum = next
  }
  const offset = sum / n
  for (let i = 0; i < n; i++) target[i] -= offset
  return origin + offset
}

export function regressions(columns: Float64Array[]) {
  const p = columns.length - 1
  const n = columns[0].length
  const matrix = columns.map(() => new Float64Array(n))
  const means = new Float64Array(columns.length)
  const sums = new Float64Array(columns.length)
  function fit(rows?: Uint32Array) {
    for (let i = 0; i <= p; i++) {
      means[i] = center(columns[i], matrix[i], rows)
      if (!rows) sums[i] = ss(matrix[i], 0)
    }
    for (let i = 0; i < p; i++) if (!reflect(matrix, i)) return false
    return true
  }
  // Later reflections leave the first k rows intact, so nested models can reuse this QR fit.
  const slopes = (response = p, k = p) => solveUpper(matrix, matrix[response], k)

  const error = () => ss(matrix[p].subarray(p), 0)
  function coefficients() {
    const df = n - p - 1
    const rss = error()
    if (df < 1 || !Number.isFinite(rss) || isNegligibleSS(rss, sums[p])) return
    const mse = rss / df
    const b = slopes()
    let intercept = means[p]
    const variance = new Float64Array(p + 1)
    variance[0] = 1 / n
    for (let j = 0; j < p; j++) {
      intercept -= means[j] * b[j]
      const unit = new Float64Array(p)
      unit[j] = 1
      const column = solveUpper(matrix, unit, p)
      let v = 0
      for (let i = 0; i <= j; i++) {
        variance[i + 1] += column[i] ** 2
        v += column[i] * means[i]
      }
      variance[0] += v * v
    }
    return [intercept, ...b].map((value, i) => {
      const se = Math.sqrt(mse * variance[i])
      const t = value / se
      return [value, se, t, t2p(t, df), 1 - rss / sums[p], df]
    })
  }
  return { fit, slopes, sums, error, coefficients }
}

// Keep draws in their original order to pair them across groups.
export function summary(point: number, draws: Float64Array) {
  const sorted = sortedCopy(draws)
  const row = [point, std(draws), quantile(sorted, 0.025, true), quantile(sorted, 0.975, true)]
  if (!row.every(Number.isFinite))
    throw new Error(
      tx(
        '重抽样存在无效估计，请检查数据量纲',
        'Invalid bootstrap estimates. Check variable scales',
      ),
    )
  return row
}
