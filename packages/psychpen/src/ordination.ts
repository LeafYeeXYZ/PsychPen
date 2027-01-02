/**
 * Summarize variation within a set of variables or associations between two sets.
 *
 * 概括一组变量的变异，或分析两组变量间的关联。
 *
 * @module ordination
 */

import { sum } from './core/base.ts'
import { c2p } from './core/distribution/c.ts'
import {
  acceleratedGram,
  dot,
  eigen,
  eigenInPlace,
  matrix,
  symmetric,
  transpose,
  zeros,
} from './core/matrix.ts'
import { centeredProduct, columnStats, MIN_NORMAL, squareUnit } from './core/moments.ts'
import { reflect, solveUpper } from './core/qr.ts'
import { tx } from './locale.ts'
import { choice, columns } from './validation.ts'

/**
 * Scaling and retention for principal component analysis (PCA).
 *
 * 主成分分析的量尺和成分保留设置。
 */
export interface PrincipalComponentOptions {
  /**
   * Use sample-standardized variables by default or centered variables in their original units for covariance PCA.
   *
   * 默认按样本标准差标准化。选用协方差矩阵时，变量仅中心化，保留原始单位。
   */
  matrix?: 'correlation' | 'covariance'
  /**
   * Number of components to score, from one to the numerical rank. Defaults to the rank.
   *
   * 计算得分的成分数，从 1 到数值秩，默认取数值秩。
   */
  components?: number
}

/**
 * The full spectrum and the selected principal components, in descending variance order.
 *
 * 完整特征值谱及选定的主成分，按方差降序排列。
 */
export interface PrincipalComponentResult {
  /**
   * Number of observations.
   *
   * 观测数。
   */
  n: number
  /**
   * Number of numerically positive eigenvalues.
   *
   * 数值上为正的特征值个数。
   */
  rank: number
  /**
   * Number of components retained.
   *
   * 保留的成分数。
   */
  components: number
  /**
   * Sample correlation or covariance matrix in input order.
   *
   * 按输入顺序排列的样本相关或协方差矩阵。
   */
  matrix: number[][]
  /**
   * Variance of every component, including zeros for dependent dimensions.
   *
   * 各成分的方差，线性相关的冗余维度记为零。
   */
  eigenvalues: number[]
  /**
   * Fraction of total variance explained by each component.
   *
   * 各成分解释的总方差比例。
   */
  explained: number[]
  /**
   * Cumulative fractions of total variance explained.
   *
   * 累计方差解释比例。
   */
  cumulative: number[]
  /**
   * Unit eigenvectors by column, with the largest absolute coefficient oriented positively.
   *
   * 每列为一个单位特征向量，绝对值最大的系数取正。
   */
  weights: number[][]
  /**
   * Weights multiplied by component SDs. For correlation PCA these are variable–component correlations.
   *
   * 权重乘以相应成分的标准差。使用相关矩阵时等于变量与成分的相关系数。
   */
  loadings: number[][]
  /**
   * Projections onto the retained components, one row per observation in input order.
   *
   * 各观测在保留成分上的投影，按输入顺序每个观测一行。
   */
  scores: number[][]
}

/**
 * Sequential Wilks test of the current and all subsequent canonical correlations.
 *
 * 对当前及后续所有典型相关系数的序贯 Wilks 检验。
 */
export interface CanonicalTest {
  /**
   * Wilks’ lambda.
   *
   * Wilks 的 Λ。
   */
  lambda: number
  /**
   * Bartlett’s approximate chi-square statistic.
   *
   * Bartlett 近似卡方统计量。
   */
  chiSquare: number
  /**
   * Degrees of freedom.
   *
   * 自由度。
   */
  df: number
  /**
   * Upper-tail probability.
   *
   * 右尾概率。
   */
  p: number
}

/**
 * Canonical variates for one set. Each matrix column corresponds to a pair.
 *
 * 一组变量的典型变量结果。各矩阵每列对应一对典型变量。
 */
export interface CanonicalSet {
  /**
   * Coefficients applied to sample-standardized variables, one row per variable.
   *
   * 作用于按样本标准差标准化后的变量的系数，每个变量一行。
   */
  weights: number[][]
  /**
   * Correlations of each input variable with its own set’s canonical variates.
   *
   * 各原始变量与本组典型变量的相关系数。
   */
  structure: number[][]
  /**
   * Correlations of each input variable with the other set’s canonical variates.
   *
   * 各原始变量与另一组典型变量的相关系数。
   */
  crossLoadings: number[][]
  /**
   * Mean squared cross-loading for each pair, the fraction of this set’s standardized variance explained by the opposite variate.
   *
   * 每对典型变量的平均交叉载荷平方，即另一组典型变量解释的本组标准化方差比例。
   */
  redundancy: number[]
  /**
   * Unit sample variance scores, one row per observation in input order.
   *
   * 样本方差为 1 的得分，按输入顺序每个观测一行。
   */
  scores: number[][]
}

/**
 * Paired canonical variates in descending correlation order.
 *
 * 按相关系数降序排列的成对典型变量。
 */
export interface CanonicalCorrelationResult {
  /**
   * Number of paired observations.
   *
   * 配对观测数。
   */
  n: number
  /**
   * Nonnegative correlations, one per variable in the smaller set.
   *
   * 非负的典型相关系数，个数等于较小一组的变量数。
   */
  correlations: number[]
  /**
   * One joint test per starting pair.
   *
   * 依次从每一对开始的联合检验。
   */
  tests: CanonicalTest[]
  /**
   * First set, oriented so the largest absolute weight in each column is positive.
   *
   * 第一组结果，每列绝对值最大的权重取正。
   */
  x: CanonicalSet
  /**
   * Second set, oriented to match the first.
   *
   * 第二组结果，方向与第一组对应。
   */
  y: CanonicalSet
}

function prepare(data: number[][], covariance = false) {
  if (data.length > 256)
    throw new RangeError(tx('变量总数不能超过 256', 'Use at most 256 variables in total'))
  const scales: number[] = []
  const z = data.map((column, i) => {
    const unit = squareUnit([column])
    const v = new Float64Array(column)
    for (let j = 0; j < v.length; j++) v[j] /= unit
    const { std, offset, mean } = columnStats(v)
    if (!(std > 0)) throw new RangeError(tx('第 {0} 列没有变异', 'Column {0} is constant', i + 1))
    const origin = v[0]
    // Keep the low part of the mean for large shifts without losing tiny values near zero.
    const low =
      Math.abs(origin) >= Math.abs(offset) ? origin - mean + offset : offset - mean + origin
    for (let j = 0; j < v.length; j++) v[j] = (v[j] - mean - low) / std
    scales.push(covariance ? std * unit : 1)
    return v
  })
  return { z, scales }
}

function project(data: Float64Array[], weights: number[][]) {
  const scores = zeros(data[0].length, weights[0].length)
  for (let i = 0; i < scores.length; i++) {
    const row = scores[i]
    for (let j = 0; j < data.length; j++) {
      const value = data[j][i]
      for (let k = 0; k < row.length; k++) row[k] += value * weights[j][k]
    }
  }
  return scores
}

function orientation(weights: ArrayLike<number>) {
  let largest = 0
  for (let i = 0; i < weights.length; i++) {
    if (Math.abs(weights[i]) > Math.abs(largest)) largest = weights[i]
  }
  return Math.sign(largest)
}

/**
 * Fit principal components to complete observations. Collinear variables reduce the rank.
 * For tied eigenvalues only the joint subspace is unique.
 *
 * 对完整观测进行主成分分析。共线变量会降低秩。特征值相同时，只有对应的联合子空间唯一。
 *
 * @param data - Two to 256 nonconstant numeric columns of equal length, with at least three rows.
 *
 * 2 至 256 列等长且有变异的数值变量，至少 3 行。
 * @param options - Matrix and number of components to score.
 *
 * 矩阵类型和计算得分的成分数。
 * @returns The spectrum and the weights, loadings and scores of retained components.
 *
 * 特征值谱及保留成分的权重、载荷和得分。
 * @throws If the input, matrix scale or requested number of components is invalid.
 *
 * 输入、矩阵量尺或成分数无效时抛出异常。
 */
export function principalComponents(
  data: number[][],
  options: PrincipalComponentOptions = {},
): PrincipalComponentResult {
  const n = columns(data, 2, 3)
  const { matrix: kind = 'correlation' } = options
  choice(kind, ['correlation', 'covariance'])
  const { z, scales } = prepare(data, kind === 'covariance')
  const total = dot(scales, scales)
  if (!Number.isFinite(total) || scales.some((v) => v * v < MIN_NORMAL))
    throw new RangeError(
      tx('协方差超出数值范围，请调整变量单位', 'Rescale variables to keep covariances in range'),
    )
  const packed = acceleratedGram(z)
  const input = symmetric(data.length, (i, j) => {
    if (i === j) return scales[i] ** 2
    const cross = packed ? packed[(i * (i + 1)) / 2 + j] : centeredProduct(z[i], z[j], 0, 0, 0, 0)
    return (cross / (n - 1)) * scales[i] * scales[j]
  })
  const { values, vectors } = eigen(input)
  const tolerance = Number.EPSILON * data.length * values[0]
  const eigenvalues = values.map((v, i) => (i < n - 1 && v > tolerance ? v : 0))
  const rank = eigenvalues.filter((v) => v > 0).length
  const { components = rank } = options
  if (!Number.isInteger(components) || components < 1 || components > rank)
    throw new RangeError(
      tx(
        '成分数须为 1 至 {0} 的整数（受矩阵秩限制）',
        'Choose 1 to {0} components, up to the matrix rank',
        rank,
      ),
    )
  const directions = Array.from({ length: components }, (_, k) =>
    orientation(vectors.map((row) => row[k])),
  )
  const weights = matrix(data.length, components, (i, j) => vectors[i][j] * directions[j])
  const loadings = matrix(
    data.length,
    components,
    (i, j) => weights[i][j] * Math.sqrt(eigenvalues[j]),
  )
  const scores = project(
    z,
    weights.map((row, i) => row.map((w) => w * scales[i])),
  )
  const variance = sum(eigenvalues)
  const explained = eigenvalues.map((v) => v / variance)
  let accumulated = 0
  const cumulative = explained.map((v, i) => (i >= rank - 1 ? 1 : (accumulated += v)))
  return {
    n,
    rank,
    components,
    matrix: input,
    eigenvalues,
    explained,
    cumulative,
    weights,
    loadings,
    scores,
  }
}

function triangulate(vectors: Float64Array[]) {
  for (let i = 0; i < vectors.length; i++) {
    if (!reflect(vectors, i))
      throw new RangeError(
        tx(
          '两组变量合并后存在共线性，请移除重复或线性相关的变量',
          'Remove duplicate or collinear variables within or across sets',
        ),
      )
  }
  return vectors
}

// At a zero singular value the two null spaces have independent bases.
function canonicalDirections(vectors: number[][], roots: number[]) {
  const basis: number[][] = []
  for (const [k, root] of roots.entries()) {
    let direction = vectors.map((row) => row[k])
    if (!root) {
      const residual = vectors.map((_, j) => 1 - sum(basis.map((v) => v[j] ** 2)))
      const pivot = residual.indexOf(Math.max(...residual))
      direction = residual.map((_, j) => Number(j === pivot))
    }
    for (const axis of basis) {
      const projection = dot(direction, axis)
      for (let j = 0; j < direction.length; j++) direction[j] -= projection * axis[j]
    }
    const length = Math.sqrt(dot(direction, direction))
    basis.push(direction.map((v) => v / length))
  }
  return basis
}

/**
 * Find paired linear combinations with maximal correlations. Sequential Bartlett tests assume
 * independent multivariate normal observations. With tied or zero correlations the weights are not unique.
 *
 * 求相关系数最大的成对线性组合。序贯 Bartlett 检验假定各观测独立且服从多元正态分布。
 * 相关系数相同或为零时，权重不唯一。
 *
 * @param x - First set of nonconstant numeric columns. Both sets must be nonempty and jointly
 * full rank, with at most 256 variables in total and more observations than variables.
 *
 * 第一组有变异的数值列。两组均不能为空，合并后须满秩，变量总数不超过 256 且小于观测数。
 * @param y - Second set of numeric columns, with the same complete rows in the same order.
 *
 * 第二组数值列，完整观测须与第一组逐行对应。
 * @returns Canonical correlations, sequential tests and results for each set.
 *
 * 典型相关系数、序贯检验及两组变量各自的结果。
 * @throws If the input is invalid or variables are numerically collinear.
 *
 * 输入无效或变量在数值上共线时抛出异常。
 */
export function canonicalCorrelation(x: number[][], y: number[][]): CanonicalCorrelationResult {
  const p = x.length,
    q = y.length,
    d = p + q
  if (!p || !q)
    throw new RangeError(tx('每组至少需要一个变量', 'Supply at least one variable per set'))
  const data = [...x, ...y]
  const n = columns(data, 2, d + 1)
  const { z } = prepare(data)
  // Work in the joint QR basis. Re-factor only the short Y block to obtain QxᵀQy
  // without forming an inverse covariance matrix or storing two full tall Q matrices.
  const r = triangulate(z.map((v) => v.slice())).map((v) => v.slice(0, d))
  const rx = r.slice(0, p)
  const ry = triangulate(r.slice(p).map((v) => v.slice()))
  const block = zeros(d)
  for (let i = 0; i < p; i++) {
    for (let j = 0; j < q; j++) {
      let v = r[p + j][i]
      for (let k = 0; k < j; k++) v -= block[i][p + k] * ry[j][k]
      block[i][p + j] = block[p + j][i] = v / ry[j][j]
    }
  }
  // The off-diagonal block and its transpose give paired singular vectors
  // directly, preserving small correlations that squaring the spectrum can lose.
  const { values, vectors } = eigenInPlace(block)
  const correlations = values
    .slice(0, Math.min(p, q))
    .map((v) => (v > d * Number.EPSILON ? Math.min(1, v) : 0))
  const scale = Math.sqrt(n - 1)
  const signs: number[] = []
  function summarize(start: number, factor: Float64Array[]): CanonicalSet {
    const size = factor.length
    const axes = canonicalDirections(vectors.slice(start, start + size), correlations)
    const weights = transpose(
      axes.map((axis, k) => {
        const w = solveUpper(factor, new Float64Array(axis), size)
        if (!start) signs.push(orientation(w))
        return Array.from(w, (v) => v * scale * signs[k])
      }),
    )
    const structure = matrix(
      size,
      axes.length,
      (i, k) => (dot(axes[k], factor[i]) * signs[k]) / scale,
    )
    const crossLoadings = structure.map((row) => row.map((v, j) => v * correlations[j]))
    const redundancy = correlations.map(
      (_, j) => sum(crossLoadings.map((row) => row[j] ** 2)) / size,
    )
    const scores = project(z.slice(start, start + size), weights)
    return { weights, structure, crossLoadings, redundancy, scores }
  }
  const first = summarize(0, rx)
  const second = summarize(p, ry)
  const tests: CanonicalTest[] = []
  let logLambda = 0
  for (let k = correlations.length - 1; k >= 0; k--) {
    const rho = correlations[k]
    if (rho < 0.9) logLambda += Math.log1p(-rho * rho)
    else {
      // Use the residual Y coordinates for 1 − ρ² when direct subtraction loses digits.
      let residual = 0
      for (let i = p; i < d; i++) {
        let value = 0
        for (let j = i; j < d; j++) value += r[j][i] * second.weights[j - p][k]
        residual += value ** 2
      }
      logLambda += Math.log(residual / (n - 1))
    }
    const df = (p - k) * (q - k)
    const chiSquare = logLambda === 0 ? 0 : -(n - 1 - (d + 1) / 2) * logLambda
    tests[k] = { lambda: Math.exp(logLambda), chiSquare, df, p: c2p(chiSquare, df) }
  }
  return { n, correlations, tests, x: first, y: second }
}
