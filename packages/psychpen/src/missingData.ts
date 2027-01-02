/**
 * Summarize missingness by variable, case and pattern and perform Little’s MCAR test.
 *
 * 按变量、被试和模式汇总缺失情况，进行 Little 完全随机缺失检验。
 *
 * @module missingData
 */

import { c2p } from './core/distribution/c.ts'
import { normalSample, subset } from './core/latent/patterns.ts'
import { cholesky } from './core/matrix.ts'
import { standardizedGroups } from './core/moments.ts'
import { tx } from './locale.ts'

/**
 * Choose whether to test for missingness completely at random (MCAR).
 *
 * 选择是否检验完全随机缺失（MCAR）假设。
 */
export interface MissingDataOptions {
  /**
   * Attempt Little’s test by default. Set to false for summaries alone.
   *
   * 默认尝试 Little 检验。设为 false 时只汇总缺失情况。
   */
  mcar?: boolean
}

/**
 * Missingness within a set of cells.
 *
 * 一组单元格的缺失情况。
 */
export interface MissingSummary {
  /**
   * Number of missing cells.
   *
   * 缺失单元格数。
   */
  missing: number
  /**
   * Fraction of cells missing, from 0 to 1.
   *
   * 缺失单元格占比，取值为 0 至 1。
   */
  rate: number
}

/**
 * Missingness within one input row.
 *
 * 单行数据的缺失情况。
 */
export interface MissingCase extends MissingSummary {
  /**
   * Zero-based index in the returned patterns array.
   *
   * 在返回的缺失模式数组中的下标，从 0 开始。
   */
  pattern: number
}

/**
 * Rows with the same set of missing variables.
 *
 * 缺失变量相同的各行。
 */
export interface MissingPattern {
  /**
   * Zero-based column indices in input order. Empty for complete cases.
   *
   * 按输入顺序列出缺失列的下标，从 0 开始。完整行对应空数组。
   */
  missing: number[]
  /**
   * Number of rows with this pattern.
   *
   * 具有该模式的行数。
   */
  count: number
  /**
   * Proportion of all rows with this pattern, from 0 to 1.
   *
   * 该模式占全部行的比例，取值为 0 至 1。
   */
  rate: number
}

/**
 * Little’s test of differences in observed means across missingness patterns.
 *
 * 比较不同缺失模式下观测均值的 Little 检验。
 */
export interface LittleMcarResult {
  /**
   * Chi-square statistic based on normal maximum likelihood estimates.
   *
   * 基于正态分布极大似然估计的卡方统计量。
   */
  statistic: number
  /**
   * Sum of the observed variable counts across distinct patterns minus the number of variables.
   *
   * 各种不同模式的观测变量数之和减去变量总数。
   */
  df: number
  /**
   * Asymptotic upper-tail probability under MCAR. A large value does not establish MCAR.
   *
   * 完全随机缺失假设下的渐近右尾概率。较大的 p 值不能证明缺失完全随机。
   */
  p: number
}

/**
 * Overall missingness, detailed counts and optional test.
 *
 * 总体缺失情况、各项明细和可选的检验结果。
 */
export interface MissingDataResult extends MissingSummary {
  /**
   * One summary per column in input order.
   *
   * 按输入列序返回的各变量缺失情况。
   */
  variables: MissingSummary[]
  /**
   * One summary per row in input order, including entirely missing rows.
   *
   * 按输入行序返回的各被试缺失情况，包括整行缺失的被试。
   */
  cases: MissingCase[]
  /**
   * Distinct patterns by decreasing count, breaking ties by first appearance.
   *
   * 按频数降序排列的缺失模式，频数相同时按首次出现顺序排列。
   */
  patterns: MissingPattern[]
  /**
   * Null if the test was skipped or could not be estimated.
   *
   * 跳过检验或无法估计时为 null。
   */
  mcar: LittleMcarResult | null
  /**
   * Explanation when the requested test is unavailable, otherwise null.
   *
   * 请求检验但无法计算时给出原因，其余情况为 null。
   */
  reason: string | null
}

type Row = readonly (string | number | null | undefined)[]

function absent(value: Row[number]) {
  return value == null || Number.isNaN(value) || (typeof value === 'string' && !value.trim())
}

function little(rows: readonly Row[], result: MissingDataResult): LittleMcarResult {
  const p = result.variables.length
  const df = result.patterns.reduce((total, pattern) => total + p - pattern.missing.length, -p)
  if (result.variables.some((v) => v.missing === rows.length))
    throw new Error(tx('有变量整列缺失', 'At least one variable is entirely missing.'))
  if (df <= 0)
    throw new Error(
      tx(
        '至少需要两种含观测值的缺失模式',
        'At least two patterns with observed values are required.',
      ),
    )
  const sample = rows.filter((_, i) => result.cases[i].missing < p)
  if (sample.length <= p)
    throw new Error(
      tx(
        '有观测值的行数须多于变量数',
        'The number of nonempty rows must exceed the number of variables.',
      ),
    )
  // Standardize before EM so the convergence criterion is invariant to measurement units.
  const columns = result.variables.map((_, j) => {
    const values = Float64Array.from(sample, (row) => {
      const value = row[j]
      if (absent(value)) return NaN
      const x = Number(value)
      if (!Number.isFinite(x))
        throw new Error(
          tx('Little 检验仅适用于数值变量', 'Little’s test requires numeric variables.'),
        )
      return x
    })
    const standardized = standardizedGroups([values])
    if (!standardized)
      throw new Error(
        tx('有变量的观测值没有变异', 'A variable has no variation in its observed values.'),
      )
    return standardized.columns[0]
  })
  const fit = normalSample(columns, 1, 1e-14)
  // EM can approach a singular solution from inside the positive definite cone.
  if (fit.decomposition.lower.some((row, i) => row[i] ** 2 <= 1e-10 * Math.max(1, fit.cov[i][i])))
    throw new Error(
      tx(
        '协方差矩阵接近奇异，请检查共线性和缺失情况',
        'The covariance matrix is nearly singular. Check collinearity and missingness.',
      ),
    )
  let statistic = 0
  for (const { idx, n, mean } of fit.patterns) {
    const factor = cholesky(subset(fit.cov, idx))
    if (!factor)
      throw new Error(tx('协方差矩阵非正定', 'The covariance matrix is not positive definite.'))
    const diff = idx.map((j, i) => mean[i] - fit.mean[j])
    for (let i = 0; i < idx.length; i++) {
      for (let j = 0; j < i; j++) diff[i] -= factor.lower[i][j] * diff[j]
      diff[i] /= factor.lower[i][i]
      statistic += n * diff[i] ** 2
    }
  }
  return { statistic, df, p: c2p(statistic, df) }
}

/**
 * Summarize all cells. Little’s test uses quantitative variables and excludes only entirely missing rows.
 *
 * 汇总所有单元格。Little 检验适用于定量变量，仅排除整行缺失的记录。
 *
 * @param rows - One row per case. Null, undefined, NaN and blank strings indicate missingness. Numeric strings are converted for the test.
 *
 * 每行一名被试。null、undefined、NaN 和空白字符串视为缺失。检验时将数字字符串转为数值。
 * @param options - Set mcar to false for categorical variables or to skip the test.
 *
 * 对分类变量或无需检验时，将 mcar 设为 false。
 * @returns Counts and proportions even when the test is unavailable, for example with a singular covariance matrix.
 *
 * 即使协方差矩阵奇异等原因导致无法检验，仍返回计数和比例。
 * @throws RangeError for empty or ragged data, invalid cells or a nonboolean mcar option.
 *
 * 数据为空、行长度不一致、单元格取值无效或 mcar 不是布尔值时抛出 RangeError。
 */
export function missingData(
  rows: readonly (readonly (string | number | null | undefined)[])[],
  options: MissingDataOptions = {},
): MissingDataResult {
  const n = rows.length,
    p = rows[0]?.length
  if (!p || rows.some((row) => row.length !== p))
    throw new RangeError(tx('请提供非空且各行等长的数据', 'Supply a nonempty rectangular dataset.'))
  if (options.mcar !== undefined && typeof options.mcar !== 'boolean')
    throw new RangeError(tx('mcar 须为布尔值', 'mcar must be a boolean.'))
  const variables = Array.from({ length: p }, () => ({ missing: 0, rate: 0 }))
  const groups = new Map<string, { missing: number[]; rows: number[] }>()
  let missing = 0
  for (const [i, row] of rows.entries()) {
    const indices: number[] = []
    for (let j = 0; j < p; j++) {
      const value = row[j]
      if (absent(value)) {
        indices.push(j)
        variables[j].missing++
        missing++
      } else if (typeof value !== 'string' && !Number.isFinite(value))
        throw new RangeError(
          tx('观测值须为有限数值或文本', 'Observed values must be finite numbers or text.'),
        )
    }
    const key = indices.join(',')
    const pattern = groups.get(key)
    if (pattern) pattern.rows.push(i)
    else groups.set(key, { missing: indices, rows: [i] })
  }
  for (const variable of variables) variable.rate = variable.missing / n
  const cases = Array<MissingCase>(n)
  const patterns = [...groups.values()]
    .toSorted((a, b) => b.rows.length - a.rows.length)
    .map((group, pattern) => {
      const count = group.rows.length,
        gaps = group.missing.length
      for (const row of group.rows) cases[row] = { missing: gaps, rate: gaps / p, pattern }
      return { missing: group.missing, count, rate: count / n }
    })
  const result: MissingDataResult = {
    missing,
    rate: missing / (n * p),
    variables,
    cases,
    patterns,
    mcar: null,
    reason: null,
  }
  if (options.mcar !== false) {
    try {
      result.mcar = little(rows, result)
    } catch (error) {
      if (!(error instanceof Error)) throw error
      result.reason = error.message
    }
  }
  return result
}
