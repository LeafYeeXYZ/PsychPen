import { c2p } from '../distribution/c.ts'
import {
  cholesky,
  dot,
  multiply,
  quad,
  spd,
  symmetric,
  transpose,
  zeros,
  type Matrix,
} from '../matrix.ts'
import type { Estimator, Moments } from './data.ts'
import type { Design, Implied, Parameter } from './model.ts'
import type { ModelFit } from './normal.ts'

/**
 * The model term released in a one-degree-of-freedom test.
 *
 * 单自由度检验中释放的模型参数。
 *
 * @inline
 */
type Target = {
  /**
   * Factor for a loading, outcome for a regression or first variable for a covariance.
   *
   * 载荷对应的因子、回归的因变量或协方差中的第一个变量。
   */
  lhs: string
  /**
   * Loading, regression, covariance or intercept.
   *
   * 载荷、回归、协方差或截距。
   */
  op: '=~' | '~' | '~~' | '~1'
  /**
   * Indicator, predictor or second variable. Empty for an intercept.
   *
   * 指标、自变量或第二个变量。截距对应空字符串。
   */
  rhs: string
  /**
   * Upper-tail probability under the restriction.
   *
   * 约束成立时的右尾概率。
   */
  p: number
}

/**
 * Model checks for one group, with observed variables in input order.
 *
 * 单组模型诊断，观测变量按输入顺序排列。
 */
export interface SemDiagnostics {
  /**
   * Model-implied covariances, or latent response correlations for ordinal data.
   *
   * 模型隐含协方差，有序数据为潜在反应相关。
   */
  implied: Matrix
  /**
   * Sample minus model-implied covariances. ML and MLR use the sample size as divisor.
   *
   * 样本协方差减去模型隐含协方差。ML 和 MLR 使用样本量作分母。
   */
  residuals: Matrix
  /**
   * Residuals divided by the product of the two sample standard deviations.
   *
   * 残差除以两个变量的样本标准差之积。
   */
  standardizedResiduals: Matrix
  /**
   * Variables with nonpositive residual variances, including latent disturbances.
   *
   * 残差方差非正的变量，包含潜变量扰动。
   */
  heywood: string[]
  /**
   * Whether the information matrix has full numerical rank at the solution.
   * This checks local identification only.
   *
   * 解处的信息矩阵是否数值满秩。此项只检查局部识别。
   */
  identified: boolean
  /**
   * Positive variances and positive definite disturbance and latent covariance matrices.
   *
   * 方差为正，且扰动和潜变量的协方差矩阵均正定。
   */
  proper: boolean
  /**
   * Fixed terms tested separately with expected information. Available for proper, identified ML fits without expression constraints.
   *
   * 使用期望信息逐项检验固定参数。适用于不含表达式约束、已识别且解恰当的 ML 模型。
   */
  modifications?: (Target & {
    /**
     * Modification index for freeing this term.
     *
     * 释放此参数的修正指数。
     */
    mi: number
    /**
     * Expected change from the fixed value in original units.
     *
     * 相对固定值的预期变化量，采用原始单位。
     */
    epc: number
    /**
     * Expected change standardized by model standard deviations.
     * Off-diagonal residual covariances use residual standard deviations.
     *
     * 按模型标准差标准化的预期变化量。非对角残差协方差使用残差标准差。
     */
    standardizedEpc: number
  })[]
  /**
   * ML score tests for identifiable single-parameter releases within each shared label.
   * For a pair, only the second parameter is listed because either release gives the same test.
   *
   * 对同标签参数逐项解除相等约束，报告可识别的 ML 得分检验。
   * 若仅两项共用标签，释放任一项的检验等价，只列第二项。
   */
  scores?: (Target & {
    /**
     * Shared parameter name.
     *
     * 约束参数的共有名称。
     */
    label: string
    /**
     * Score chi-square statistic.
     *
     * 得分检验的卡方统计量。
     */
    chi: number
    /**
     * Degrees of freedom.
     *
     * 自由度。
     */
    df: number
  })[]
  /**
   * The number of candidate tests and free parameters exceeds the computation limit.
   *
   * 候选检验与自由参数的数量超出计算上限。
   */
  omitted?: 'size'
}

type Term = Pick<Parameter, 'i' | 'j' | 'kind'>

type Candidate = Omit<Parameter, 'value'> & { loading?: boolean }

function* candidates(group: Design): Generator<Candidate> {
  const { parameters, dimension: d, p } = group
  const indicators = new Set(group.loadings.map((t) => t.i))
  const ancestors = Array.from({ length: d }, () => new Set<number>())
  const edges = new Set<number>()
  const pairs = new Set<number>()
  for (const { i, j } of group.orderedPaths) {
    ancestors[i].add(j)
    for (const k of ancestors[j]) ancestors[i].add(k)
    edges.add(i * d + j)
  }
  const counts = new Uint32Array(parameters.length)
  for (const { id } of parameters) if (id >= 0) counts[id]++
  const seen = new Set<number>()
  for (const t of parameters) {
    if (t.kind === 'residual') pairs.add(Math.min(t.i, t.j) * d + Math.max(t.i, t.j))
    // With three or more equal terms, freeing the first leaves a distinct restriction.
    if (t.id < 0 || counts[t.id] > 2 || seen.has(t.id))
      yield { ...t, loading: group.loadings.includes(t) }
    seen.add(t.id)
  }
  for (let i = 0; i < d; i++)
    for (let j = 0; j < d; j++) {
      if (i === j) continue
      const structural = !indicators.has(i) && !indicators.has(j)
      if (
        i < j &&
        (structural || (indicators.has(i) && indicators.has(j))) &&
        !pairs.has(i * d + j)
      )
        yield { kind: 'residual', i, j, id: -1 }
      if (
        (structural || (indicators.has(i) && j >= p)) &&
        !edges.has(i * d + j) &&
        !ancestors[j].has(i)
      )
        yield { kind: 'path', i, j, id: -1, loading: indicators.has(i) }
    }
}

// Every covariance derivative is f(uv′+vu′). The columns of [H Σ] contain
// all possible u and v, so candidate tests can share their inner products.
function geometry(group: Design, fit: Implied, implied: Matrix, k: number) {
  const { p, dimension: d } = group
  const basis = fit.h.slice(0, p).map((row, i) => row.concat(fit.cov[i]))
  const weighted = multiply(spd(implied).inverse, basis)
  const inner = multiply(transpose(basis), weighted)
  function direction({ kind, i, j }: Term) {
    const path = kind === 'path'
    return {
      a: i,
      b: path ? j + d : j,
      c: path ? fit.mean[j] : kind === 'mean' ? 1 : 0,
      f: kind === 'mean' ? 0 : kind === 'residual' && i === j ? 0.5 : 1,
    }
  }
  type Direction = ReturnType<typeof direction>
  function information(x: Direction, y: Direction) {
    const aa = inner[x.a][y.a]
    return aa * x.c * y.c + x.f * y.f * (aa * inner[x.b][y.b] + inner[x.a][y.b] * inner[x.b][y.a])
  }
  const free = group.parameters.filter((t) => t.id >= 0).map((t) => ({ ...direction(t), id: t.id }))
  const expected = zeros(k)
  for (const a of free) for (const b of free) expected[a.id][b.id] += information(a, b)
  return { weighted, expected, direction, information, free }
}

function tests(
  output: SemDiagnostics,
  fit: ModelFit,
  sample: Moments,
  names: string[],
  space: ReturnType<typeof geometry>,
) {
  const {
    k,
    meanStructure,
    groups: [group],
  } = fit.model
  const { cov, residual, mean } = fit.fits[0]
  const { weighted, direction, information, free } = space
  const terms: Candidate[] = []
  for (const t of candidates(group)) {
    terms.push(t)
    if (terms.length * Math.max(1, k) ** 2 > 250_000_000) {
      output.omitted = 'size'
      return
    }
  }
  output.modifications = []
  output.scores = []
  const delta = sample.mean.map((v, i) => (meanStructure ? v - mean[i] : 0))
  const error = symmetric(group.p, (i, j) => output.residuals[i][j] + delta[i] * delta[j])
  const wt = transpose(weighted)
  const gradients = multiply(wt, multiply(error, weighted))
  const location = wt.map((row) => dot(row, delta))
  function score({ a, b, f, c }: ReturnType<typeof direction>) {
    return f * gradients[a][b] + c * location[a]
  }
  const nuisance = Array<number>(k).fill(0)
  for (const dir of free) nuisance[dir.id] += score(dir)
  const correction = fit.vcov.map((row) => dot(row, nuisance) * sample.n)
  for (const t of terms) {
    const { kind, i, j, loading } = t
    const dir = direction(t)
    const cross = Array<number>(k).fill(0)
    for (const other of free) cross[other.id] += information(dir, other)
    const total = information(dir, dir)
    // The ML covariance matrix inverts the full-sample information. Work per observation here.
    const efficient = total - sample.n * quad(cross, fit.vcov)
    if (!(efficient > 1e-12 * total)) continue
    const s = score(dir) - dot(cross, correction)
    const epc = s / efficient
    const chi = sample.n * s * epc
    const op: Target['op'] = loading ? '=~' : kind === 'path' ? '~' : kind === 'mean' ? '~1' : '~~'
    const target = {
      lhs: names[loading ? j : i],
      op,
      rhs: kind === 'mean' ? '' : names[loading ? i : j],
      p: c2p(chi, 1),
    }
    if (t.id >= 0) {
      output.scores.push({ ...target, label: t.label ?? '', chi, df: 1 })
      continue
    }
    const standardizedEpc =
      kind === 'path'
        ? epc * Math.sqrt(cov[j][j] / cov[i][i])
        : kind === 'mean'
          ? epc / Math.sqrt(cov[i][i])
          : i === j
            ? epc / cov[i][i]
            : epc / Math.sqrt(residual[i][i] * residual[j][j])
    output.modifications.push({ ...target, mi: chi, epc, standardizedEpc })
  }
  output.modifications.sort((a, b) => b.mi - a.mi)
}

export function diagnostics(
  fit: ModelFit & { info?: { h: Matrix } },
  sample: Moments,
  names: string[],
  estimator: Estimator,
  scoreTests = true,
): SemDiagnostics {
  const group = fit.model.groups[0]
  const f = fit.fits[0]
  const implied = symmetric(group.p, (i, j) => f.cov[i][j])
  const residuals = symmetric(group.p, (i, j) => sample.cov[i][j] - implied[i][j])
  const standardizedResiduals = symmetric(
    group.p,
    (i, j) => residuals[i][j] / Math.sqrt(sample.cov[i][i] * sample.cov[j][j]),
  )
  const space = estimator === 'WLSMV' ? undefined : geometry(group, f, implied, fit.model.k)
  const information = space?.expected ?? fit.info?.h
  const jacobian = fit.coordinates?.jacobian
  const local =
    information && jacobian
      ? multiply(transpose(jacobian), multiply(information, jacobian))
      : information
  const identified = !!local && !!cholesky(local, 1e-12)
  const output: SemDiagnostics = {
    implied,
    residuals,
    standardizedResiduals,
    heywood: names.filter((_, i) => f.residual[i][i] <= 0),
    identified,
    proper: fit.proper,
  }
  if (!jacobian && scoreTests && estimator === 'ML' && space && identified && fit.proper)
    tests(output, fit, sample, names, space)
  return output
}
