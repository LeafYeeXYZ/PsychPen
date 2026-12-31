import { tx } from '../../locale.ts'
import { extract } from '../factors/extract.ts'
import { possibleFactors } from '../factors/options.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { matrix, symmetric, zeros, type Matrix } from '../matrix.ts'
import { runSync } from '../parallel/sync.ts'
import { prepareSemData, semOutput, type SemFit, type SemMoments } from './advanced.ts'
import { checkParameters } from './data.ts'
import { rotateEsem, turn } from './esemRotation.ts'
import { interval } from './expressions.ts'
import { estimate } from './model.ts'
import { compile, specification, type SemModel, type SemTerm } from './specification.ts'

/**
 * One exploratory block with orthogonal unit-variance factors.
 *
 * 单个探索性测量模块，因子正交且方差为 1。
 */
export interface EsemOptions {
  /**
   * Distinct continuous indicators in the order to report them.
   *
   * 按报告顺序排列、互不重复的连续指标。
   */
  items: readonly string[]
  /**
   * Total number of factors, at least two. Bi-quartimin requires at least three, including the general factor.
   *
   * 因子总数，至少两个。biquartimin 旋转至少需要三个因子，含一般因子。
   */
  factors: number
  /**
   * Optional continuous outcome regressed jointly on all factors. Excluded from the rotation criterion.
   *
   * 可选的连续结果变量，由全部因子共同预测。结果变量不参与旋转准则的计算。
   */
  outcome?: string
  /**
   * MLR by default. Covariance input requires ML.
   *
   * 默认 MLR。输入协方差矩阵时须选 ML。
   */
  estimator?: 'ML' | 'MLR'
  /**
   * Kaiser-normalized orthogonal rotation. Varimax by default. Bi-quartimin exempts the general factor from the simplicity criterion.
   *
   * 采用 Kaiser 归一化的正交旋转。默认 varimax。biquartimin 的简单结构准则不约束一般因子。
   */
  rotation?: 'varimax' | 'biquartimin'
}

/**
 * Joint fit and rotation-adjusted inference for one ESEM.
 *
 * 探索性结构方程模型的联合拟合结果和考虑旋转的推断。
 */
export interface EsemFit {
  /**
   * Indicators in diagnostic matrix order.
   *
   * 按诊断矩阵顺序排列的指标。
   */
  items: string[]
  /**
   * Rotated factor names. The general factor comes first for bi-quartimin.
   *
   * 旋转后的因子名。biquartimin 旋转将一般因子放在首位。
   */
  factors: string[]
  /**
   * Outcome, if specified, last in diagnostic matrices.
   *
   * 指定的结果变量，位于诊断矩阵末位。
   */
  outcome?: string
  /**
   * Estimator used in the joint model.
   *
   * 联合模型采用的估计方法。
   */
  estimator: 'ML' | 'MLR'
  /**
   * Orthogonal rotation criterion.
   *
   * 正交旋转准则。
   */
  rotation: 'varimax' | 'biquartimin'
  /**
   * Number of complete records.
   *
   * 完整记录数。
   */
  n: number
  /**
   * Global fit including the outcome, if present.
   *
   * 整体拟合指标，指定结果变量时包含该变量。
   */
  fit: SemFit['fit']
  /**
   * Rotated loadings and slopes in original units, residual variances and fixed unit factor variances.
   * Delta-method standard errors are local to the selected rotation optimum.
   *
   * 原始单位下的旋转载荷和回归系数、残差方差，以及固定为 1 的因子方差。
   * Delta 法标准误仅适用于所选的局部最优旋转解。
   */
  parameters: SemFit['parameters']
  /**
   * Joint covariance diagnostics and local identification checks.
   *
   * 联合协方差诊断和局部识别检查。
   */
  diagnostics: Pick<
    SemFit['diagnostics'],
    'proper' | 'identified' | 'implied' | 'residuals' | 'standardizedResiduals' | 'heywood'
  >
}

export function esemVariables(options: EsemOptions) {
  const { items, factors, estimator = 'MLR', outcome, rotation = 'varimax' } = options
  if (
    !Array.isArray(items) ||
    Object.keys(options).some(
      (key) => !['items', 'factors', 'estimator', 'outcome', 'rotation'].includes(key),
    ) ||
    !['ML', 'MLR'].includes(estimator) ||
    !['varimax', 'biquartimin'].includes(rotation)
  )
    throw new RangeError(
      tx(
        '请检查 ESEM 的指标、估计方法和旋转准则',
        'Check the ESEM indicators, estimator and rotation.',
      ),
    )
  const variables = outcome === undefined ? [...items] : [...items, outcome]
  if (variables.some((v) => typeof v !== 'string' || !v.trim()))
    throw new RangeError(
      tx('指标和结果变量名不能为空', 'Indicator and outcome names must be nonempty strings.'),
    )
  uniqueVariables(variables)
  if (
    !possibleFactors(items.length).includes(factors) ||
    factors < (rotation === 'varimax' ? 2 : 3)
  )
    throw new RangeError(
      tx(
        '请检查因子数和指标数。varimax 至少需要两个因子，biquartimin 至少需要三个因子。',
        'Check the factor and indicator counts. Varimax requires at least two factors and bi-quartimin at least three.',
      ),
    )
  checkParameters(variables.length * (factors + 1) + factors)
  return variables
}

// The unrestricted outcome regression gives the joint covariance a factor
// form. Use a pivoted triangular basis to identify that form during estimation.
function initialize(cov: Matrix, items: readonly string[], variables: string[], factors: string[]) {
  const k = factors.length
  const sd = cov.map((row, i) => Math.sqrt(row[i]))
  const r = symmetric(cov.length, (i, j) => (i === j ? 1 : cov[i][j] / (sd[i] * sd[j])))
  const { load, h } = extract(r, k, 'ml')
  const pivot = new Map<number, number>()
  for (let i = 0; i < k; i++) {
    let best = -1,
      norm = 0
    for (let j = 0; j < items.length; j++) {
      if (pivot.has(j)) continue
      let sum = 0
      for (let l = i; l < k; l++) sum += load[j][l] ** 2
      if (sum > norm) {
        best = j
        norm = sum
      }
    }
    if (norm < 1e-12)
      throw new RangeError(
        tx(
          '指标载荷矩阵不满秩，请减少因子数',
          'The indicator loadings lack full rank. Reduce the number of factors.',
        ),
      )
    pivot.set(best, i)
    for (let j = i + 1; j < k; j++) {
      const x = load[best][i],
        y = load[best][j],
        d = Math.hypot(x, y)
      if (d > 0) turn(load, i, j, x / d, y / d)
    }
  }
  const terms: SemTerm[] = []
  for (const [i, item] of variables.entries()) {
    for (const [j, factor] of factors.entries()) {
      const path: SemTerm =
        i < items.length
          ? { lhs: factor, op: '=~', rhs: item }
          : { lhs: item, op: '~', rhs: factor }
      if ((pivot.get(i) ?? k) < j) path.fixed = 0
      else path.start = load[i][j] * sd[i]
      terms.push(path)
    }
    terms.push({ lhs: item, op: '~~', rhs: item, start: Math.max(0.005, 1 - h[i]) * cov[i][i] })
  }
  return terms
}

/**
 * Fit an exploratory measurement block and optional outcome regression jointly.
 *
 * 联合拟合探索性测量模块与可选的结果变量回归。
 *
 * @param data - Complete records from one group or, for ML only, sample moments.
 *
 * 单组完整记录或仅适用于 ML 的样本矩。
 *
 * @param options - Continuous indicators, factor count, rotation and optional continuous outcome.
 *
 * 连续指标、因子数、旋转方法和可选的连续结果变量。
 *
 * @returns Joint fit, rotated loadings and any outcome slopes, with rotation-adjusted standard errors.
 *
 * 联合拟合指标、旋转后的载荷和可选的回归系数，以及考虑旋转的标准误。
 *
 * @throws If the solution is improper or unidentified, or the rotation curvature is unstable.
 *
 * 解不恰当、未识别或旋转曲率不稳定时抛出异常。
 */
export function fitEsem(data: readonly Observation[] | SemMoments, options: EsemOptions): EsemFit {
  const variables = esemVariables(options)
  const { items, factors: k, outcome, estimator = 'MLR', rotation = 'varimax' } = options
  const bifactor = rotation === 'biquartimin',
    p = variables.length
  const factors = Array.from({ length: k }, (_, j) => {
    let name = bifactor ? (j === 0 ? 'G' : 'S' + j) : 'F' + (j + 1)
    while (variables.includes(name)) name += '_'
    return name
  })
  const base: SemModel = {
    estimator,
    scaling: 'variance',
    orthogonal: true,
    factors: Object.fromEntries(factors.map((name) => [name, items])),
    terms: outcome ? [{ lhs: outcome, op: '~', rhs: factors[0] }] : [],
  }
  const { sample, fit } = runSync(prepareSemData(data, specification(base)))
  const spec = specification({
    ...base,
    terms: initialize(sample.cov, items, variables, factors),
  })
  const model = compile(spec, variables, sample)
  const result = fit(model)
  const summary = semOutput(spec, model, result, sample, false)
  const { diagnostics, parameters } = summary
  if (!diagnostics.proper || !diagnostics.identified)
    throw new RangeError(
      tx(
        'ESEM 解不恰当或模型未识别，请检查指标和因子数',
        'The ESEM solution is improper or unidentified. Check the indicators and factor count.',
      ),
    )
  const raw = zeros(p, k),
    ids = matrix(p, k, () => -1)
  const terms = model.design.groups[0].parameters
  for (const t of terms)
    if (t.kind === 'path') {
      raw[t.i][t.j - p] = estimate(t, result.x)
      ids[t.i][t.j - p] = t.id
    }
  const { load, se } = rotateEsem(raw, items.length, bifactor, ids, result.vcov)
  for (const [index, t] of terms.entries())
    if (t.kind === 'path') {
      const i = t.i,
        j = t.j - p
      parameters[index] = { ...parameters[index], fixed: false, ...interval(load[i][j], se[i][j]) }
    }
  return {
    items: [...items],
    factors,
    outcome,
    estimator,
    rotation,
    n: summary.n,
    fit: summary.fit,
    parameters,
    diagnostics,
  }
}
