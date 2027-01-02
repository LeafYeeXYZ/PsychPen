/**
 * Measure linear and rank associations, adjust for covariates and compare correlations.
 *
 * 衡量线性相关和秩相关，控制协变量或比较相关系数。
 *
 * @module correlation
 */

export {
  pointBiserial,
  phiCorrelation,
  kendallW,
  type PointBiserialResult,
  type PhiCorrelationResult,
  type KendallWResult,
} from './associationShortcuts.ts'
export {
  kendallSample,
  kendallRanks,
  kendall,
  type KendallResult,
} from './core/correlation/kendall.ts'
export { pearsonSample, PearsonCorrTest } from './core/correlation/pearson.ts'
export { unitResidual } from './core/correlation/partial.ts'
export { compareDependentCorrelations } from './core/correlation/dependent.ts'
export type { CorrelationTableOptions, CorrelationTableResult } from './correlationTable.ts'

import { sp } from './core/base.ts'
import { kendallRanks, kendallSample } from './core/correlation/kendall.ts'
import { ResidualError, unitResidual } from './core/correlation/partial.ts'
import { PearsonCorrTest } from './core/correlation/pearson.ts'
import { t2p, z2p } from './core/distribution/index.ts'
import { ranks, spearman as ranked } from './core/nonparam/rank.ts'
import {
  tableRows,
  type CorrelationTableOptions,
  type CorrelationTableResult,
} from './correlationTable.ts'
import { tx } from './locale.ts'
import { checkAlpha, choice, columns, invalidValue } from './validation.ts'

/**
 * Compute Pearson’s `r` and the two-sided p-value for testing whether the population correlation is zero.
 *
 * 计算 Pearson 相关系数 `r`，并给出检验总体相关系数是否为零的双侧 p 值。
 *
 * @param x - First variable, with at least three finite observations and nonzero variance.
 *
 * 第一个变量，至少有三个有限观测值且须有变异。
 *
 * @param y - Nonconstant second variable, paired with `x` by position.
 *
 * 第二个变量，须有变异，与 `x` 逐项配对。
 *
 * @param alpha - Significance level in (0, 1) for the Fisher interval. Defaults to 0.05. With only three pairs, `ci` is `undefined`.
 *
 * Fisher 置信区间的显著性水平，取值在 (0, 1) 内，默认为 0.05。仅有三对观测时，`ci` 为 `undefined`。
 */
export function pearson(x: number[], y: number[], alpha = 0.05) {
  columns([x, y], 2, 3)
  checkAlpha(alpha)
  return new PearsonCorrTest(x, y, alpha)
}

/**
 * Compute Spearman’s ρ (`rho`) using average ranks for ties. The two-sided p-value is exact for up to nine pairs without ties.
 *
 * 计算 Spearman 秩相关系数 ρ（`rho`），并列值取平均秩。不超过九对且没有并列值时，返回精确的双侧 p 值。
 *
 * @param x - First variable, with at least three finite values and at least two distinct ranks.
 *
 * 第一个变量，至少有三个有限观测值，且至少有两个不同的秩。
 *
 * @param y - Nonconstant second variable, paired with `x` by position.
 *
 * 第二个变量，须有变异，与 `x` 逐项配对。
 */
export function spearman(x: number[], y: number[]) {
  columns([x, y], 2, 3)
  return ranked(ranks(x), ranks(y))
}

/**
 * Test partial correlation using residuals after adjusting for the same controls.
 *
 * 用剔除相同控制变量后的残差检验偏相关。
 *
 * @param first - Centered residuals of the first variable, scaled to unit length.
 *
 * 第一个变量的残差，须已中心化并归一化为单位长度。
 *
 * @param second - Unit-length centered residuals of the second variable, in matching row order.
 *
 * 第二个变量的残差，须按相同行序排列，已中心化且长度为 1。
 *
 * @param df - Degrees of freedom, n − k − 2 for n observations and k controls. Must be at least 1.
 *
 * 自由度。n 条观测、k 个控制变量时取 n − k − 2，至少为 1。
 *
 * @returns Partial r, the two-sided t test and a 95% Fisher interval. Both bounds are `NaN` when `df` is 1.
 *
 * 偏相关系数、双侧 t 检验结果和 95% Fisher 置信区间。自由度为 1 时，区间上下限均为 `NaN`。
 */
export function partialTest(first: Float64Array, second: Float64Array, df: number) {
  if (df < 1 || first.length !== second.length)
    throw new RangeError(tx('请检查自由度与样本量', 'Check degrees of freedom and sample size'))
  const width = df > 1 ? 1.959963984540054 / Math.sqrt(df - 1) : NaN
  const r = Math.min(1, Math.max(-1, sp(first, second, [0, 0])))
  const z = Math.atanh(r)
  const t = r * Math.sqrt(df / (1 - r * r))
  const ci: [number, number] = [Math.tanh(z - width), Math.tanh(z + width)]
  return { r, t, df, p: t2p(t, df), ci }
}

/**
 * Measure the correlation between two variables after adjusting both for the same controls.
 *
 * 控制相同的变量后，计算两个变量的偏相关系数。
 *
 * @param x - First variable. With k controls, provide at least k + 3 complete observations.
 *
 * 第一个变量。控制 k 个变量时，至少需要 k + 3 条完整观测。
 *
 * @param y - Second variable in the same row order. Both variables must retain variation after adjustment.
 *
 * 按相同行序排列的第二个变量。两个变量在控制后均须保留变异。
 *
 * @param controls - One or more control columns aligned with `x` and `y`. Exclude constant or collinear columns.
 *
 * 与 `x`、`y` 行序一致的控制变量，每个变量一列，至少一列。排除常数列和共线列。
 *
 * @returns Partial r, a two-sided t test and a 95% Fisher interval. Both bounds are `NaN` with exactly k + 3 observations.
 *
 * 偏相关系数、双侧 t 检验结果和 95% Fisher 置信区间。恰有 k + 3 条观测时，区间上下限均为 `NaN`。
 */
export function partialCorrelation(x: number[], y: number[], controls: number[][]) {
  const n = columns([x, y, ...controls], 3, controls.length + 3)
  const basis: Float64Array[] = []
  for (const control of controls) {
    const v = new Float64Array(control)
    unitResidual(v, basis, true)
    basis.push(v)
  }
  const a = new Float64Array(x),
    b = new Float64Array(y)
  unitResidual(a, basis, false)
  unitResidual(b, basis, false)
  return partialTest(a, b, n - controls.length - 2)
}

/**
 * Compare Pearson correlations in two independent groups using Fisher’s z. Neither correlation may equal ±1.
 *
 * 用 Fisher z 变换比较两个独立组的 Pearson 相关系数。任一组的相关系数均不能等于 ±1。
 *
 * @param first - Two columns for the first group, with at least four paired observations.
 *
 * 第一组的两列数据，至少需要四对观测。
 *
 * @param second - Two columns for the second group, with at least four pairs. Group sizes may differ.
 *
 * 第二组的两列数据，至少需要四对观测。两组样本量可以不同。
 *
 * @returns The two correlations, their difference (first minus second), z and a two-sided p-value.
 *
 * 两组的相关系数、相关系数之差（第一组减第二组）、z 和双侧 p 值。
 */
export function compareCorrelations(first: [number[], number[]], second: [number[], number[]]) {
  const groups = [first, second].map(([x, y]) => {
    if (x.length < 4)
      throw new RangeError(
        tx('每个独立组至少需要四对数据', 'Each independent group needs at least four pairs.'),
      )
    const { r } = pearson(x, y)
    if (!(Math.abs(r) < 1))
      throw new RangeError(
        tx('完全相关时无法作 Fisher z 比较', 'Fisher’s z is undefined for perfect correlations.'),
      )
    return { n: x.length, r, z: Math.atanh(r) }
  })
  const [a, b] = groups
  const z = (a.z - b.z) / Math.sqrt(1 / (a.n - 3) + 1 / (b.n - 3))
  return { groups, difference: a.r - b.r, z, p: 2 * z2p(-Math.abs(z)) }
}

/**
 * Options for testing the distinct pairs of a correlation matrix.
 *
 * 相关矩阵中各变量对的检验选项。
 */
export interface CorrelationPairOptions {
  /**
   * Coefficient to estimate. Defaults to Pearson’s r.
   *
   * 相关系数的种类，默认为 Pearson r。
   */
  method?: 'pearson' | 'spearman' | 'kendall' | 'partial'
  /**
   * Use complete rows across all columns (default) or separately for each pair and its controls.
   *
   * 默认整行删除，也可按每对变量及控制变量单独筛选完整记录。
   */
  missing?: 'listwise' | 'pairwise'
  /**
   * Significance level for Pearson intervals in (0, 1). Defaults to 0.05.
   *
   * Pearson 置信区间的显著性水平，取值在 (0, 1) 内，默认 0.05。
   */
  alpha?: number
  /**
   * Aligned control columns. Required only for partial correlations.
   *
   * 与目标变量逐行对齐的控制变量列，仅偏相关需要。
   */
  controls?: (number | null | undefined)[][]
}

type Method = NonNullable<CorrelationPairOptions['method']>

type Columns = (number | null | undefined)[][]

function allComplete(data: Columns): data is number[][] {
  let valid = true
  for (const column of data) {
    if (column.length !== data[0].length)
      throw new RangeError(tx('各列行数须相同', 'Columns must have the same length'))
    for (const value of column) {
      if (value == null || Number.isNaN(value)) valid = false
      else if (!Number.isFinite(value)) invalidValue()
    }
  }
  return valid
}

function complete(data: Columns): number[][] {
  const output: number[][] = data.map(() => [])
  rows: for (let row = 0; row < data[0].length; row++) {
    for (const column of data) if (!Number.isFinite(column[row])) continue rows
    for (let col = 0; col < data.length; col++) output[col].push(Number(data[col][row]))
  }
  return output
}

function* testedPairs(data: number[][], controls: number[][], method: Method, alpha: number) {
  const n = data[0].length
  if (method === 'pearson') {
    for (const { i, j, ...test } of PearsonCorrTest.pairs(data, alpha))
      yield { i, j, n, test: { method, ...test, ci: Math.abs(test.r) < 1 ? test.ci : undefined } }
    return
  }

  const df = n - controls.length - 2
  const basis: Float64Array[] = []
  function residual(values: number[], control: boolean) {
    const x = new Float64Array(values)
    unitResidual(x, basis, control)
    return x
  }
  for (const column of controls) basis.push(residual(column, true))
  const samples =
    method === 'kendall'
      ? ({ method, columns: data.map(kendallSample) } as const)
      : method === 'spearman'
        ? ({ method, columns: data.map(ranks) } as const)
        : ({ method, columns: data.map((column) => residual(column, false)) } as const)
  for (let i = 0; i < data.length - 1; i++)
    for (let j = i + 1; j < data.length; j++) {
      if (samples.method === 'partial') {
        const test = partialTest(samples.columns[i], samples.columns[j], df)
        yield {
          i,
          j,
          n,
          test: {
            method: samples.method,
            ...test,
            ci: df > 1 && Math.abs(test.r) < 1 ? test.ci : undefined,
          },
        }
      } else {
        const tied = Boolean(samples.columns[i].tied || samples.columns[j].tied)
        const test =
          samples.method === 'spearman'
            ? ranked(samples.columns[i], samples.columns[j])
            : kendallRanks(samples.columns[i], samples.columns[j])
        const r = 'tau' in test ? test.tau : test.rho
        yield { i, j, n, test: { method: samples.method, r, p: test.p, exact: test.exact, tied } }
      }
    }
}

/**
 * Yield the distinct pairs of a correlation matrix in ascending column order.
 * Pairwise deletion recomputes ranks and control regressions on each subset.
 * The resulting matrix need not be positive semidefinite.
 *
 * 按列索引升序逐对返回相关矩阵的检验结果。
 * 成对删除时，在每个子样本内重新编秩或拟合控制变量的回归，所得矩阵不一定半正定。
 *
 * @param data - Two or more aligned numeric columns. Use null, undefined or NaN for missing values.
 *
 * 至少两列逐行对齐的数值数据。缺失值用 null、undefined 或 NaN 表示。
 *
 * @param options - Coefficient, missing-data rule, Pearson interval level or partial-correlation controls.
 *
 * 设置相关系数种类、缺失值处理方式、Pearson 区间水平或偏相关的控制变量。
 *
 * @returns Each pair has zero-based indices `i < j`, a complete-case count n and a test with coefficient r
 * and unadjusted two-sided p. Pearson and partial intervals are undefined with one test degree of freedom or a perfect correlation.
 * Partial intervals use 95% confidence. Rank tests report ties and whether the test was exact.
 *
 * 每对给出从 0 开始的列索引 `i < j`、有效样本量 n 和检验结果 test，其中 r 为相关系数，p 为未校正的双侧概率。
 * Pearson 相关及偏相关在检验自由度为 1 或完全相关时不提供区间，偏相关的置信水平固定为 95%。秩相关标明并列情况和是否采用精确检验。
 *
 * @throws Listwise deletion requires every pair to be estimable. With pairwise deletion, a short sample,
 * constant variable or rank-deficient adjustment instead leaves that pair’s test undefined.
 *
 * 整行删除时，任一变量对无法估计即抛出错误。成对删除时，若样本不足、变量为常量或控制后秩亏，
 * 仅该对的 test 为 undefined。
 */
export function* correlationPairs(
  data: (number | null | undefined)[][],
  {
    method = 'pearson',
    missing = 'listwise',
    alpha = 0.05,
    controls = [],
  }: CorrelationPairOptions = {},
) {
  if (
    !['pearson', 'spearman', 'kendall', 'partial'].includes(method) ||
    (missing !== 'pairwise' && missing !== 'listwise')
  )
    throw new RangeError(
      tx('请检查相关方法与缺失值设置', 'Check the correlation and missing-data options.'),
    )
  if ((method === 'partial') !== Boolean(controls.length))
    throw new RangeError(
      tx('仅偏相关须提供控制变量', 'Provide controls for partial correlation only.'),
    )
  if (method !== 'pearson' && alpha !== 0.05)
    throw new RangeError(
      tx('仅 Pearson 相关可设置区间水平', 'Only Pearson intervals have a configurable level.'),
    )
  checkAlpha(alpha)
  if (data.length < 2) throw new RangeError(tx('至少需要两列数据', 'Supply at least two columns.'))
  const all = [...data, ...controls]
  const completeInput = allComplete(all)
  const min = method === 'kendall' ? 2 : 3 + controls.length
  // Keep the shared rank caches and Gram kernel when no pair needs its own sample.
  if (
    missing === 'listwise' ||
    (completeInput &&
      method !== 'partial' &&
      all[0].length >= min &&
      all.every((column) => column.some((value) => value !== column[0])))
  ) {
    const sample = completeInput ? all : complete(all)
    if (sample[0].length < min)
      throw new RangeError(
        tx('至少需要 {0} 条完整记录', 'At least {0} complete cases are required.', min),
      )
    yield* testedPairs(sample.slice(0, data.length), sample.slice(data.length), method, alpha)
    return
  }
  for (let i = 0; i < data.length - 1; i++)
    for (let j = i + 1; j < data.length; j++) {
      const [a, b, ...adjust] = complete([data[i], data[j], ...controls])
      const n = a.length
      if (n >= min && a.some((x) => x !== a[0]) && b.some((x) => x !== b[0])) {
        try {
          for (const { test } of testedPairs([a, b], adjust, method, alpha)) yield { i, j, n, test }
          continue
        } catch (error) {
          if (!(error instanceof ResidualError)) throw error
        }
      }
      yield { i, j, n, test: undefined }
    }
}

/**
 * Combine means, sample SDs and correlations. For each requested α, use the
 * variable's descriptive sample and further exclude incomplete item responses.
 * Item missingness never changes the correlations. Spearman ranks are computed
 * within each sample, with exact tests for up to nine untied pairs.
 *
 * 合并均值、样本标准差和相关系数。估计各变量的 α 时，在该变量的描述统计样本中再排除
 * 题目缺失的记录。题目缺失不改变相关分析样本。Spearman 在各自样本内编秩，无并列且
 * 不超过九对时采用精确检验。
 *
 * @param data - Two or more aligned numeric columns. Missing values are null, undefined or NaN.
 *
 * 至少两列对齐的数值数据。缺失值用 null、undefined 或 NaN 表示。
 *
 * @param options - Correlation method, deletion rule and diagonal entries.
 *
 * 相关方法、缺失值处理方式及对角线设置。
 *
 * @returns Variable summaries and all pairwise coefficients, tests and sample sizes.
 *
 * 逐变量摘要及各变量对的相关系数、检验结果和样本量。
 *
 * @throws Invalid options, misaligned or infinite values, or undefined α.
 * Listwise deletion also requires three complete cases and nonconstant variables.
 * Pairwise deletion leaves individual short or constant pairs untested.
 *
 * 设置无效、列长不一致、含无穷值或 α 无法估计时抛出错误。整行删除还要求至少三条
 * 完整记录且各变量均有变异。成对删除时仅跳过样本不足或含常量的变量对。
 */
export function correlationTable(
  data: (number | null | undefined)[][],
  options: CorrelationTableOptions = {},
): CorrelationTableResult {
  const { method = 'pearson', missing } = options
  choice(method, ['pearson', 'spearman'])
  const pairs = Array.from(correlationPairs(data, { method, missing }), ({ i, j, n, test }) => ({
    i,
    j,
    n,
    r: test?.r,
    p: test?.p,
  }))
  return { rows: tableRows(data, options), pairs }
}
