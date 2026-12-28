import { tx } from '../../locale.ts'
import { isNegligibleSS, pairedSums } from '../center.ts'
import { f2p, p2f } from '../distribution/f.ts'
import { MIN_NORMAL, squareUnit } from '../moments.ts'

/** Shrout–Fleiss 六种评分者信度。每列一名评分者，所有评分使用同一批对象。 */
export function intraclass(columns: number[][]) {
  const n = columns[0]?.length ?? 0,
    k = columns.length
  if (k < 2 || n < 3 || columns.some((col) => col.length !== n))
    throw new Error(
      tx(
        '至少需要三名对象和两列完整评分',
        'At least three subjects and two complete rating columns are required',
      ),
    )
  let sums = pairedSums(columns)
  const total = sums.subjects + sums.between + sums.error
  if (!Number.isFinite(total) || total < MIN_NORMAL) {
    const unit = squareUnit(columns)
    if (unit !== 1) sums = pairedSums(columns.map((col) => col.map((v) => v / unit)))
  }
  const { subjects, between, error } = sums
  if (!(subjects + error > 0))
    throw new Error(
      tx(
        '至少三名对象且评分须有变异',
        'At least three subjects and variation in ratings are required',
      ),
    )
  const df1 = n - 1,
    df2 = df1 * (k - 1),
    withinDf = n * (k - 1)
  const b = subjects / df1,
    j = between / (k - 1)
  const e = isNegligibleSS(error, subjects) ? 0 : error / df2
  const within = (between + e * df2) / withinDf

  // 分子、分母同乘一个常数不影响结果。误差均方为零时仍保留可识别的完全一致情形。
  function estimate(subject: number, residual: number, rater = residual) {
    const offset = (rater - residual) / n
    const delta = subject - residual
    return {
      single: delta / (subject + (k - 1) * residual + k * offset),
      average: delta / (subject + offset),
    }
  }
  function model(residual: number, df: number, absolute = false) {
    const f = b / residual
    const p = Number.isNaN(f) ? NaN : f2p(f, df1, df)
    const rater = absolute ? j : residual
    const icc = estimate(b, residual, rater)
    let intervalDf = df
    if (absolute && rater + residual > 0) {
      // 双向随机模型的区间另用近似自由度。消去 MSJ / MSE 中的分母。
      const scale = Math.max(rater, residual)
      const a = k * icc.single * (rater / scale)
      const c = (n * (1 + (k - 1) * icc.single) - k * icc.single) * (residual / scale)
      intervalDf = (df * (a + c) ** 2) / (df1 * a ** 2 + c ** 2)
    }
    const valid = Number.isFinite(intervalDf) && intervalDf > 0
    const upperF = valid ? p2f(0.025, df1, intervalDf) : NaN
    const lowerF = valid ? p2f(0.025, intervalDf, df1) : NaN
    const low = estimate(b / upperF, residual, rater)
    const high = estimate(b * lowerF, residual, rater)
    function result(unit: 'single' | 'average') {
      return { icc: icc[unit], f, df1, df2: df, p, low: low[unit], high: high[unit] }
    }
    return { single: result('single'), average: result('average') }
  }
  const rows = [model(within, withinDf), model(e, df2, true), model(e, df2)]
  return [...rows.map((row) => row.single), ...rows.map((row) => row.average)]
}
