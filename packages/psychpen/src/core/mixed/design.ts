import { tx } from '../../locale.ts'
import { dot } from '../matrix.ts'
import { standardizedGroups } from '../moments.ts'
import { reflect, solveUpper } from '../qr.ts'

/**
 * Aligned columns and prediction rows for a linear mixed model.
 *
 * 线性混合模型中按行对齐的数据列和用于预测的设计行。
 */
export type MixedInput = {
  /**
   * Response values in observation order.
   *
   * 按观测顺序排列的因变量取值。
   */
  outcome: Float64Array
  /**
   * One group ID per observation, numbered consecutively from 0.
   *
   * 每条观测对应一个组别编号，从 0 开始连续编号。
   */
  ids: Uint32Array
  /**
   * Fixed-effect columns excluding the intercept.
   *
   * 固定效应列，不含截距。
   */
  fixed: Float64Array[]
  /**
   * One block ID per fixed-effect column. Columns in the same block share a joint F test.
   *
   * 每列固定效应对应一个区块编号。同一区块的列联合做 F 检验。
   */
  blocks: number[]
  /**
   * Predictor for the random slope, which may correlate with the random intercept.
   *
   * 随机斜率对应的预测变量。随机斜率与随机截距允许相关。
   */
  slope?: Float64Array
  /**
   * Integer observation times for AR(1) residuals, distinct within each group.
   *
   * 拟合 AR(1) 残差结构时的整数观测时点，组内时点须互不重复。
   */
  time?: Float64Array
  /**
   * Prediction rows concatenated in order, each starting with the intercept weight followed by fixed-effect weights.
   *
   * 按行拼接的预测权重。每行先写截距权重，再按顺序填写各固定效应的权重。
   */
  predictions?: number[]
  /**
   * Restricted maximum likelihood (REML) or maximum likelihood (ML).
   *
   * 限制最大似然法（REML）或最大似然法（ML）。
   */
  method: 'REML' | 'ML'
}

/**
 * Group row indices by ID and sort within each ID by time when supplied.
 *
 * 按 ID 对行索引分组。若提供时间，则在各组内按时间排序。
 */
export function sequence({ ids, time }: MixedInput) {
  const n = ids.length
  let count = 0
  for (const group of ids) count = Math.max(count, group + 1)
  const begin = new Uint32Array(count + 1)
  for (const group of ids) begin[group + 1]++
  for (let i = 1; i <= count; i++) begin[i] += begin[i - 1]
  const order = new Uint32Array(n),
    next = begin.slice()
  for (let i = 0; i < n; i++) order[next[ids[i]]++] = i
  if (time)
    for (let i = 0; i < count; i++) {
      const group = order.subarray(begin[i], begin[i + 1])
      group.set(group.toSorted((a, b) => time[a] - time[b]))
    }
  return { order, begin, count }
}
type Groups = ReturnType<typeof sequence>

function standardized(col: Float64Array) {
  const normalized = standardizedGroups([col])
  if (!normalized)
    throw new Error(
      tx(
        '设计矩阵不满秩，请检查共线性或恒定预测变量',
        'Rank-deficient design. Check for collinearity or constant predictors',
      ),
    )
  return { x: normalized.columns[0], mean: normalized.mean, sd: normalized.sd }
}

function denominatorDf(fixed: Float64Array[], { order, begin, count }: Groups) {
  const inside = fixed.map((x) => {
    for (let g = 0; g < count; g++) {
      const first = x[order[begin[g]]]
      for (let j = begin[g] + 1; j < begin[g + 1]; j++) if (x[order[j]] !== first) return true
    }
    return false
  })
  const within = inside.filter(Boolean).length
  const betweenDf = count - 1 - fixed.length + within
  const withinDf = order.length - count - within
  // Match nlme's intercept degrees of freedom for one grouping level.
  const df = [
    fixed.length ? Math.max(withinDf, betweenDf) : Math.max(count, withinDf),
    ...inside.map((v) => (v ? withinDf : betweenDf)),
  ]
  if (df.some((d) => d <= 0))
    throw new Error(
      tx(
        '有效自由度不足，请增加 ID 或观测次数，或减少参数',
        'Insufficient degrees of freedom. Add IDs or observations, or reduce the number of parameters',
      ),
    )
  return df
}

// Carry only R from [X, y] between panels. Early panels may lack entire groups
// or time points, so apply the rank test only to the final factor.
export function mixedQr(columns: Float64Array[], panel = 16384) {
  const m = columns.length,
    n = columns[0].length
  if (n * m <= 2_000_000 && n <= panel * 16) return columns.map((col) => col.slice())
  const qr = columns.map(() => new Float64Array(panel + m))
  for (let start = 0; start < n; start += panel) {
    const count = Math.min(panel, n - start)
    for (let j = 0; j < m; j++) {
      qr[j].set(columns[j].subarray(start, start + count), m)
      if (count < panel) qr[j].fill(0, m + count)
    }
    for (let j = 0; j < m; j++) reflect(qr, j, 0)
  }
  return qr.map((col) => col.slice(0, m))
}

export function prepare(input: MixedInput, groups: Groups) {
  const { fixed, slope, time, outcome, method } = input
  const n = outcome.length,
    p = fixed.length + 1
  const df = denominatorDf(fixed, groups)
  const y = standardized(outcome),
    terms = fixed.map(standardized),
    random = slope && standardized(slope)
  const x = [new Float64Array(n).fill(1), ...terms.map((col) => col.x)]
  // Profiling OLS residuals avoids subtracting two large sums of squares.
  const qr = mixedQr([...x, y.x])
  for (let j = 0; j < p; j++)
    if (!reflect(qr, j))
      throw new Error(
        tx(
          '设计矩阵不满秩，请检查共线性、恒定预测变量或缺失的组别与时点组合',
          'Rank-deficient design. Check for collinearity, constant predictors or missing group-by-time cells',
        ),
      )
  const residual = qr[p].subarray(p)
  const spread = Math.sqrt(dot(residual, residual) / n)
  if (!(spread > 1e-10))
    throw new Error(
      tx(
        '固定效应完全预测了因变量，无法估计随机效应',
        'Fixed effects predict the outcome perfectly, leaving no variance for random effects',
      ),
    )
  const offset = solveUpper(qr, qr[p], p)
  for (let j = 0; j < p; j++) for (let i = 0; i < n; i++) y.x[i] -= offset[j] * x[j][i]
  for (let i = 0; i < n; i++) y.x[i] /= spread
  const scale = y.sd * spread
  const reml = method === 'REML',
    d = reml ? n - p : n
  const constant =
    d * (1 + Math.log(2 * Math.PI) + 2 * Math.log(scale)) +
    (reml ? 2 * terms.reduce((s, t) => s + Math.log(t.sd), 0) : 0)
  return {
    n,
    p,
    d,
    reml,
    constant,
    groups,
    df,
    terms,
    random,
    time,
    offset,
    y,
    spread,
    scale,
    columns: [...x, y.x],
  }
}
export type Design = ReturnType<typeof prepare>
