import { tx } from '../../locale.ts'
import { sp, sum } from '../base.ts'
import { f2p } from '../distribution/index.ts'
import { acceleratedGram } from '../matrix.ts'
import { project, type Checkpoint } from '../qr.ts'
import { groupModel } from './model.ts'

// The Gram matrix is symmetric, so cyclic Jacobi rotations suffice to find its eigenvalues.
function roots(matrix: Float64Array[], count: number) {
  const n = matrix.length
  const tolerance = Number.EPSILON * sum(matrix.map((row, i) => row[i]))
  for (let sweep = 0; sweep < 50; sweep++) {
    let changed = false
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++) {
        const cross = matrix[i][j]
        if (Math.abs(cross) <= tolerance) continue
        changed = true
        const half = (matrix[j][j] - matrix[i][i]) / (2 * cross)
        const t = (half < 0 ? -1 : 1) / (Math.abs(half) + Math.hypot(1, half))
        const cosine = 1 / Math.sqrt(1 + t * t),
          sine = t * cosine
        matrix[i][i] -= t * cross
        matrix[j][j] += t * cross
        matrix[i][j] = matrix[j][i] = 0
        for (let r = 0; r < n; r++) {
          if (r === i || r === j) continue
          const x = matrix[r][i],
            y = matrix[r][j]
          matrix[r][i] = matrix[i][r] = cosine * x - sine * y
          matrix[r][j] = matrix[j][r] = sine * x + cosine * y
        }
      }
    if (!changed)
      return matrix
        .map((row, i) => Math.max(0, row[i]))
        .toSorted((a, b) => b - a)
        .slice(0, count)
  }
  throw new Error(
    tx(
      '多元检验未收敛，请检查因变量相关和残差秩',
      'Multivariate test failed to converge. Check outcome correlations and residual rank',
    ),
  )
}

function statistic(value: number, f: number, df1: number, df2: number) {
  if (df2 <= 0) return { value, f: NaN, df1, df2: NaN, p: NaN }
  return { value, f, df1, df2, p: f2p(f, df1, df2) }
}

function multivariateTests(values: number[], p: number, q: number, df: number) {
  const s = Math.min(p, q),
    r = Math.max(p, q)
  const pillai = sum(values.map((v) => v / (1 + v)))
  const complement = sum(values.map((v) => 1 / (1 + v)))
  const logLambda = -sum(values.map((v) => Math.log1p(v)))
  const power = p * p + q * q > 5 ? Math.sqrt(((p * q) ** 2 - 4) / (p * p + q * q - 5)) : 1
  const wilksDf = (df - (p - q + 1) / 2) * power - (p * q - 2) / 2
  const trace = sum(values)
  const traceDf = s * (df - p - 1) + 2
  const royDf = df - r + q
  return [
    statistic(pillai, (((df - p + s) / r) * pillai) / complement, p * q, s * (df - p + s)),
    statistic(
      Math.exp(logLambda),
      (Math.expm1(-logLambda / power) * wilksDf) / (p * q),
      p * q,
      wilksDf,
    ),
    statistic(trace, (traceDf * trace) / (s * p * q), p * q, traceDf),
    statistic(values[0], (royDf * values[0]) / r, r, royDf),
  ]
}

/**
 * Fit MANOVA or MANCOVA with groups encoded as consecutive integers.
 *
 * 用连续整数编码的组别做多元方差分析或多元协方差分析。
 *
 * @param codes - One group code per observation, from 0 to `k − 1`.
 *
 * 每条观测的组别编码，取值从 0 到 `k − 1`。
 *
 * @param k - Number of nonempty groups.
 *
 * 非空组的数量。
 *
 * @param controls - An empty array for MANOVA or aligned covariate columns for MANCOVA.
 *
 * 多元方差分析传入空数组，多元协方差分析传入按行对齐的协变量列。
 *
 * @param outcomes - One column per outcome in the same row order as `codes`.
 *
 * 每个因变量一列，与 `codes` 按行对齐。
 *
 * @param pause - Callback awaited between fitting steps.
 *
 * 拟合步骤之间调用并等待其完成的回调函数。
 *
 * @returns `mult` gives the joint tests and `uni` gives the individual tests in outcome order.
 *
 * `mult` 给出联合检验结果，`uni` 按因变量顺序列出各自的单独检验结果。
 */
export async function manova(
  codes: number[],
  k: number,
  controls: number[][],
  outcomes: number[][],
  pause: Checkpoint,
) {
  const { responses, df } = await groupModel(codes, k, controls, outcomes, pause)
  const p = responses.length
  const scales = responses.map(({ error }) => Math.sqrt(error))
  const corr = responses.map(() => new Float64Array(p))
  const products = p >= 10 ? acceleratedGram(responses.map((r) => r.residual)) : undefined
  for (let i = 0; i < p; i++) {
    corr[i][i] = 1
    for (let j = 0; j < i; j++) {
      const dot =
        products?.[(i * (i + 1)) / 2 + j] ??
        sp(responses[i].residual, responses[j].residual, [0, 0])
      corr[i][j] = corr[j][i] = dot / scales[i] / scales[j]
    }
    await pause()
  }
  const singular = tx(
    '多元方差模型无法估计，请检查因变量相关和残差秩',
    'Model estimation failed. Check outcome correlations and residual rank',
  )
  if (
    !(await project(
      corr.map((v) => v.slice()),
      p,
      pause,
    ))
  )
    throw new Error(singular)
  // Whitening with the Cholesky factor of E gives scores B with BBᵀ similar to E⁻¹H.
  const scores = responses.map(({ effect }, i) => effect.map((v) => v / scales[i]))
  for (let i = 0; i < p; i++) {
    for (let j = 0; j <= i; j++) {
      let v = corr[i][j]
      for (let h = 0; h < j; h++) v -= corr[i][h] * corr[j][h]
      if (j < i) {
        const factor = v / corr[j][j]
        corr[i][j] = factor
        for (let g = 0; g < k; g++) scores[i][g] -= factor * scores[j][g]
      } else {
        if (!(v > 0)) throw new Error(singular)
        corr[i][i] = Math.sqrt(v)
        for (let g = 0; g < k; g++) scores[i][g] /= corr[i][i]
      }
    }
    await pause()
  }
  const rows =
    p <= k
      ? scores
      : Array.from({ length: k }, (_, i) => Float64Array.from(scores, (row) => row[i]))
  const gram = rows.map((x) => Float64Array.from(rows, (y) => sp(x, y, [0, 0])))
  const values = roots(gram, Math.min(p, k - 1))
  return { mult: multivariateTests(values, p, k - 1, df), uni: responses.map((r) => r.test) }
}
