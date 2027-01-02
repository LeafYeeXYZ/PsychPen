import { tx } from '../../locale.ts'
import { choice } from '../../validation.ts'
import { quantile, sum } from '../base.ts'
import { c2p } from '../distribution/c.ts'
import { deviance } from '../distribution/utils.ts'
import { cholesky, correlation, dot, gram, multiply, spd, type Matrix } from '../matrix.ts'
import { runSync } from '../parallel/sync.ts'
import { normalSampler } from '../random.ts'
import { tuckerCongruence } from './alignment.ts'
import { commonRoots, extract, type Extraction } from './extract.ts'
import { defaultOmega, possibleFactors, type FactorExtensions } from './options.ts'
import { simulations } from './parallel.ts'
import { permutations } from './permutation.ts'
import { retention } from './retention.ts'
import { bestStart, rotate, type Rotation } from './rotate.ts'
import { checkMatrix, itemMatrixPlan } from './sample.ts'
import { factorScores, itemDiagnostics } from './scores.ts'
import { loadingBootstrap, validateStability } from './stability.ts'

/**
 * Complete item columns and settings for exploratory factor analysis.
 *
 * 探索性因素分析的完整题目数据和分析设置。
 */
export interface FactorInput extends FactorExtensions {
  /**
   * One column per item, with participants in the same order.
   *
   * 每题一列，各列被试顺序须一致。
   */
  columns: Float64Array[]
  /**
   * Use polychoric correlations for ordinal items or Pearson correlations otherwise.
   *
   * 有序题使用多分相关，否则使用 Pearson 相关。
   */
  ordinal: boolean
  /**
   * Factor count to retain, or 0 to use parallel analysis.
   *
   * 保留的因子数，设为 0 时用平行分析确定。
   */
  requested: number
  /**
   * Additional factor counts to include in the fit table.
   *
   * 在拟合指标表中一并比较的其他因子数。
   */
  compare: number[]
  /**
   * Extract factors by minimum residuals, principal axis factoring or maximum likelihood.
   *
   * 采用最小残差法、主轴因子法或最大似然法提取因子。
   */
  extraction: Extraction
  /**
   * Rotation of the extracted loadings. Use `none` to keep the initial solution.
   *
   * 对提取的因子载荷进行旋转。选 `none` 可保留初始解。
   */
  rotation: Rotation
  /**
   * Number of simulated samples for parallel analysis.
   *
   * 平行分析的模拟样本数。
   */
  iterations: number
  /**
   * Random seed for parallel analysis and rotation.
   *
   * 平行分析与旋转使用的随机种子。
   */
  seed: number
}

/**
 * Estimate total ω by minimum residual factor analysis.
 * A −1 in `keys` marks a reverse-scored item. Models with negative degrees of freedom are rejected.
 *
 * 用最小残差法提取因子并估计总 ω 系数。
 * `keys` 中的 −1 表示反向计分。模型自由度为负时不估计 ω。
 *
 * @param items - At least three item columns in matching participant order. Complete cases must outnumber items.
 *
 * 每题一列，各列被试顺序一致。至少三题，完整作答人数须多于题数。
 * @param factors - A count returned by `possibleFactors`. Omit to use `defaultOmega`.
 *
 * 取 `possibleFactors` 列出的因子数之一。省略时由 `defaultOmega` 根据题数确定。
 */
export function omega(items: (Float64Array | number[])[], factors?: number) {
  const k = factors === undefined ? defaultOmega(items.length) : factors
  if (!possibleFactors(items.length).includes(k))
    throw new RangeError(
      items.length < 3
        ? tx('总 ω 至少需要 3 道题', 'Total ω requires at least three items')
        : tx(
            '请检查因子数，模型自由度不能为负',
            'Choose a factor count with nonnegative model degrees of freedom',
          ),
    )
  if (items.length >= items[0].length)
    throw new Error(
      tx('Omega 完整样本量须大于题目数', 'Omega requires more complete cases than items'),
    )
  const r = correlation(items)
  checkMatrix(r)
  const { load, h } = extract(r, k, 'minres')
  // Schmid–Leiman preserves communalities. Higher-order loadings only set scoring directions.
  const keys = scoringKeys(load, k)
  const total = r.reduce((s, row, i) => s + dot(row, keys) * keys[i], 0)
  const value = 1 - (r.length - sum(h)) / total
  if (!Number.isFinite(value) || !(total > 0))
    throw new Error(
      tx(
        'Omega 计算失败，请检查题目变异、样本量和因子数',
        'Check item variance, sample size and number of factors for omega',
      ),
    )
  return { value, keys, k, underidentified: false }
}

function scoringKeys(load: Matrix, k: number) {
  if (k === 1) {
    const sign = sum(load.map((row) => row[0])) < 0 ? -1 : 1
    return load.map((row) => (row[0] * sign < 0 ? -1 : 1))
  }
  const orthogonal = rotate(load, 'varimax').load
  const { load: pattern, phi } = rotate(orthogonal, 'oblimin')
  let general
  if (k === 2) {
    const g = Math.sqrt(Math.abs(phi[0][1]))
    general = [g, g * Math.sign(phi[0][1])]
  } else general = extract(phi, 1, 'minres', 'auxiliary').load.map((row) => row[0])
  return pattern.map((row) => (dot(row, general) < 0 ? -1 : 1))
}

const ratio = (v: number, w: number) => (v + w > 1e-24 ? v / (v + w) : NaN)

function adequacy(r: Matrix) {
  const { inverse, logdet, lower } = spd(r)
  const off = r.map((row, i) => dot(row, row) - row[i] ** 2)
  const partial = inverse.map((row, i) =>
    row.reduce((s, v, j) => (i === j ? s : s + (v * v) / (row[i] * inverse[j][j])), 0),
  )
  return {
    kmo: ratio(sum(off), sum(partial)),
    msa: off.map((v, i) => ratio(v, partial[i])),
    inverse,
    nullFit: -logdet,
    lower,
  }
}

// For sample and model Cholesky factors A and B, solve X = B⁻¹(A − B) to avoid
// cancellation between the trace and log determinant near a perfect fit.
// Off-diagonal entries contribute x², diagonals d − log(1 + d) with d = x(2 + x).
function discrepancy(a: Matrix, b: Matrix) {
  const x = new Float64Array(a.length)
  let value = 0
  for (let j = 0; j < a.length; j++) {
    for (let i = j; i < a.length; i++) {
      let v = a[i][j] - b[i][j]
      for (let h = j; h < i; h++) v -= b[i][h] * x[h]
      x[i] = v / b[i][i]
      value += i === j ? deviance(x[i] * (2 + x[i])) : x[i] ** 2
    }
  }
  return value
}

function fitRow(r: Matrix, n: number, load: Matrix, nullFit: number, lower: Matrix) {
  const p = r.length,
    k = load[0].length,
    model = gram(load)
  let ss = 0
  for (let i = 0; i < p; i++) {
    model[i][i] = 1
    for (let j = 0; j < i; j++) ss += (model[i][j] - r[i][j]) ** 2
  }
  const rms = Math.sqrt(ss / (p * (p - 1)))
  const df0 = (p * (p - 1)) / 2,
    df = df0 - p * k + (k * (k - 1)) / 2
  const fit = cholesky(model)
  if (!fit) return [k, NaN, df, NaN, NaN, NaN, NaN, rms]
  const objective = discrepancy(lower, fit.lower)
  const adj = n - 1 - (2 * p + 5) / 6,
    weight = adj - (2 * k) / 3
  const chi = Math.max(0, objective * weight)
  const nullExcess = Math.max(0, nullFit * adj - df0)
  const cfi = nullExcess > 0 ? 1 - Math.max(chi - df, 0) / nullExcess : NaN
  const tli = df > 0 ? (nullFit / df0 - objective / df) / (nullFit / df0 - 1 / weight) : NaN
  const rmsea = df > 0 ? Math.sqrt(Math.max(chi / (df * n) - 1 / (n - 1), 0)) : NaN
  return [k, chi, df, df > 0 ? c2p(chi, df) : NaN, rmsea, cfi, tli, rms]
}

/**
 * Fit an exploratory factor model and compare candidate factor counts.
 * Each row of `items` gives sampling adequacy, communality, uniqueness and the item’s loadings.
 *
 * 拟合探索性因素模型并比较候选因子数。
 * `items` 每行依次给出一道题的取样适切性、共同度、独特性和因子载荷。
 *
 * @param input - Complete item columns and model settings. Set `requested` to 0 for selection by parallel analysis.
 *
 * 完整的题目得分列与模型设置。将 `requested` 设为 0 时用平行分析确定因子数。
 * @param progress - Receives updates during parallel analysis and loading bootstraps.
 *
 * 接收平行分析和因子载荷 Bootstrap 的进度提示。
 */
export function exploratory(
  input: FactorInput,
  progress?: (
    /**
     * Current simulation or bootstrap progress.
     *
     * 当前模拟或重抽样的进度。
     */
    message: string,
  ) => void,
) {
  return runSync(factorPlan(input, progress))
}

export function* factorPlan(input: FactorInput, progress?: (message: string) => void) {
  validateStability(input)
  const { parallel: method = 'normal' } = input
  choice(method, ['normal', 'permutation'])
  if (method === 'permutation' && !input.ordinal && input.ordinalItems === undefined)
    throw new RangeError(
      tx('置换平行分析须包含有序题', 'Permutation parallel analysis requires ordinal items'),
    )
  if (input.scores !== undefined) choice(input.scores, ['regression', 'bartlett'])
  if (
    input.crossLoading !== undefined &&
    !(Number.isFinite(input.crossLoading) && input.crossLoading > 0 && input.crossLoading <= 1)
  )
    throw new RangeError(
      tx('交叉载荷阈值应大于 0 且不超过 1', 'Use a cross-loading cutoff above 0 and at most 1'),
    )
  const {
    columns,
    ordinal,
    iterations,
    seed,
    extraction,
    rotation,
    compare,
    requested,
    ordinalItems,
  } = input
  if (ordinal && ordinalItems !== undefined)
    throw new RangeError(
      tx('请在全部有序题与混合题型中选择一种', 'Choose either ordinal or mixed items'),
    )
  if (input.retention !== undefined) {
    if (!Array.isArray(input.retention) || new Set(input.retention).size !== input.retention.length)
      throw new RangeError(tx('请指定不重复的因子数判据', 'Specify distinct retention criteria'))
    for (const criterion of input.retention) choice(criterion, ['map', 'vss', 'ekc'])
  }
  if (input.vssMax !== undefined && !input.retention?.includes('vss'))
    throw new RangeError(
      tx('设置 VSS 比较上限时请选择 VSS', 'Select VSS when setting its upper limit'),
    )
  const p = columns.length,
    n = columns[0].length
  const r = yield* itemMatrixPlan(columns, ordinal, ordinalItems)
  const decomposition = checkMatrix(r)
  const criteria = input.retention?.length ? retention(r, input, decomposition) : undefined
  const pc = decomposition.values
  const { kmo, msa, nullFit, lower, inverse } = adequacy(r)
  const chi = nullFit * (n - 1 - (2 * p + 5) / 6),
    df = (p * (p - 1)) / 2
  const observed = commonRoots(r)
  const normal = normalSampler(seed, n * p * iterations)
  const report = (completed: number) => {
    progress?.(tx('平行分析 {0} / {1}', 'Parallel analysis {0} / {1}', completed, iterations))
  }
  const simulated =
    method === 'permutation'
      ? yield* permutations(input, report)
      : yield* simulations(n, p, iterations, normal, report)
  const { reference, workers, valid, failures } = simulated
  const parallel = { method, attempts: iterations, valid, failures }
  const threshold = reference.map((col) => quantile(col, 0.95))
  let suggested = 0
  while (suggested < p && observed[suggested] > threshold[suggested]) suggested++
  const allowed = possibleFactors(p)
  const k = requested || Math.min(allowed[allowed.length - 1], Math.max(1, suggested))
  const base = extract(r, k, extraction)
  // Keep rotation starts identical when only the reference distribution changes.
  if (method === 'permutation' && k > 1 && (rotation === 'geominQ' || rotation === 'oblimin'))
    normal.reserve(iterations, n * p)
  const start =
    k > 1 && (rotation === 'geominQ' || rotation === 'oblimin')
      ? yield* bestStart(base.load, rotation, normal.draw, workers)
      : undefined
  const { load, phi, variance } = rotate(base.load, rotation, start, input.target)
  const congruence =
    input.reference !== undefined ? tuckerCongruence(input.reference, load) : undefined
  const structure = multiply(load, phi)
  const items = load.map((row, i) => [msa[i], base.h[i], 1 - base.h[i], ...row])
  const counts = [...new Set([k, ...compare])].toSorted((a, b) => a - b)
  const fit = counts.map((count) => {
    if (count === k) return fitRow(r, n, base.load, nullFit, lower)
    try {
      return fitRow(r, n, extract(r, count, extraction).load, nullFit, lower)
    } catch {
      return [count, NaN, NaN, NaN, NaN, NaN, NaN, NaN]
    }
  })
  let cumulative = 0
  return {
    kmo,
    chi,
    df,
    pValue: c2p(chi, df),
    correlationMatrix: r,
    parallel,
    retention: criteria,
    congruence,
    bootstrap: input.bootstrap
      ? yield* loadingBootstrap(input, load, base.load, progress, phi)
      : undefined,
    diagnostics: itemDiagnostics(load, input.crossLoading),
    scores: input.scores ? factorScores(input, inverse, load, structure, base.h) : undefined,
    suggested,
    k,
    /**
     * Rows contain the factor count, χ², df, p, RMSEA, CFI, TLI and RMSR.
     * As in psych::fa with correlation input, RMSR divides the sum of squared
     * residuals over distinct pairs by p(p − 1) before taking the square root.
     * Here p is the number of items.
     *
     * 每行依次为因子数、χ²、自由度、p 值、RMSEA、CFI、TLI 和 RMSR。
     * RMSR 与 psych::fa 输入相关矩阵时一致，将不重复题对的残差平方和
     * 除以 p(p − 1) 后开方，p 为题数。
     */
    fit,
    items,
    phi,
    structure,
    spectrum: pc.map((v, j) => [v, observed[j], threshold[j]]),
    variance: variance.map((v) => [v, v / p, (cumulative += v / p)]),
  }
}
