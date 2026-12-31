import { tx } from '../../locale.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { spd, symmetric } from '../matrix.ts'
import { columnStats } from '../moments.ts'
import type { Plan } from '../parallel/jobs.ts'
import { runSync } from '../parallel/sync.ts'
import { latentColumns } from './columns.ts'
import { pairwise } from './comparison.ts'
import type { Data, Moments } from './data.ts'
import { diagnostics } from './diagnostics.ts'
import { inference, interval } from './expressions.ts'
import { estimate, sequence } from './model.ts'
import { fitNormal, normalContext } from './normal.ts'
import type { NormalSample } from './patterns.ts'
import { compile, specification, type SemModel, type Specification } from './specification.ts'
import { fitOrdinal, ordinalContext } from './weighted.ts'

/**
 * Sufficient statistics from one complete sample, for ML only.
 *
 * 同一批完整样本的充分统计量，仅适用于 ML。
 */
export interface SemMoments {
  /**
   * Distinct observed variable names in matrix order.
   *
   * 按矩阵顺序排列、不重复的观测变量名。
   */
  variables: readonly string[]
  /**
   * Symmetric positive definite covariance matrix.
   *
   * 对称正定的协方差矩阵。
   */
  covariance: readonly (readonly number[])[]
  /**
   * Number of complete cases, greater than the observed dimension.
   *
   * 完整记录数，须大于观测变量数。
   */
  n: number
  /**
   * Sample means in matrix order. Required for a mean structure.
   *
   * 按矩阵顺序排列的样本均值。拟合均值结构时必填。
   */
  means?: readonly number[]
  /**
   * Covariance divisor. Defaults to n − 1, converted to n for ML.
   *
   * 协方差分母。默认 n − 1，ML 拟合时换算为 n。
   */
  divisor?: 'n' | 'n-1'
}

/**
 * Individual records or sufficient statistics for a single group.
 *
 * 单组的个体记录或充分统计量。
 *
 * @inline
 */
type Source = readonly Observation[] | SemMoments
function raw(data: Source): data is readonly Observation[] {
  return Array.isArray(data)
}
function summary(data: SemMoments, spec: Specification): NormalSample {
  if (spec.estimator !== 'ML')
    throw new RangeError(
      tx(
        '协方差矩阵输入仅支持 ML，MLR 和 WLSMV 需要原始记录',
        'Covariance input requires ML. MLR and WLSMV need individual observations.',
      ),
    )
  const { variables: order, covariance, n, means, divisor = 'n-1' } = data
  const p = spec.variables.length
  if (
    !Array.isArray(order) ||
    order.length !== p ||
    !spec.variables.every((v) => order.includes(v)) ||
    !Number.isSafeInteger(n) ||
    n <= p ||
    !['n', 'n-1'].includes(divisor) ||
    !Array.isArray(covariance) ||
    covariance.length !== p ||
    covariance.some((r) => !Array.isArray(r) || r.length !== p || !r.every(Number.isFinite))
  )
    throw new RangeError(
      tx(
        '请核对协方差矩阵、变量名及样本量，样本量须大于变量数',
        'Check the covariance matrix, names and sample size. The sample size must exceed the variable count.',
      ),
    )
  if (
    (spec.meanStructure && !means) ||
    (means !== undefined &&
      (!Array.isArray(means) || means.length !== p || !means.every(Number.isFinite)))
  )
    throw new RangeError(
      tx('请为每个观测变量提供样本均值', 'Supply one sample mean per observed variable.'),
    )
  const indices = spec.variables.map((v) => order.indexOf(v))
  const mean = indices.map((i) => (spec.meanStructure && means ? means[i] : 0))
  const factor = divisor === 'n' ? 1 : (n - 1) / n
  const cov = symmetric(p, (i, j) => {
    const a = covariance[indices[i]][indices[j]],
      b = covariance[indices[j]][indices[i]]
    if (Math.abs(a - b) > 1e-12 * Math.max(Math.abs(a), Math.abs(b)))
      throw new RangeError(tx('协方差矩阵须对称', 'The covariance matrix must be symmetric.'))
    return a * factor
  })
  const decomposition = spd(
    cov,
    tx('协方差矩阵须正定', 'The covariance matrix must be positive definite.'),
  )
  return {
    n,
    mean,
    cov,
    decomposition,
    patterns: [{ idx: sequence(p), absent: [], rows: [], n, mean, cov }],
    missing: false,
    columns: [],
    cuts: [],
    stats: mean.map((m, i) => ({ mean: m, variance: cov[i][i], n })),
  }
}

export function* prepareSemData(source: Source, spec: Specification) {
  const { variables, ordered, estimator, meanStructure } = spec,
    p = variables.length
  const ordinal = ordered ? p : 0
  const sample = raw(source) ? undefined : summary(source, spec)
  const data = raw(source)
    ? latentColumns(source, variables, undefined, false, ordinal, false).groups
    : []
  // Work in original units so equality constraints also apply across different item scales.
  if (!meanStructure && !sample)
    for (const column of data[0]) {
      const first = column[0],
        { offset } = columnStats(column)
      for (let i = 0; i < column.length; i++) column[i] = column[i] - first - offset
    }
  const input: Data = {
    data,
    n: sample?.n ?? data[0][0].length,
    ordinal,
    p,
    center: Array<number>(p).fill(0),
    scale: Array<number>(p).fill(1),
  }
  if (ordered) {
    const ctx = yield* ordinalContext(input)
    return {
      sample: ctx.samples[0],
      fit: (m: ReturnType<typeof compile>) => fitOrdinal(m.design, ctx),
    }
  }
  const ctx = normalContext(input, estimator === 'MLR', sample)
  return {
    sample: ctx.samples[0],
    fit: (m: ReturnType<typeof compile>) => fitNormal(m.design, ctx, 0, m.mapping),
  }
}

type Fit = ReturnType<typeof fitNormal> | ReturnType<typeof fitOrdinal>
export function semOutput(
  spec: Specification,
  model: ReturnType<typeof compile>,
  fit: Fit,
  sample: Moments,
  scoreTests = true,
) {
  const { names, rows, design } = model
  const { estimator } = spec
  for (const cuts of fit.fits[0].cuts)
    if (cuts.some((v, i) => i > 0 && v <= cuts[i - 1]))
      throw new RangeError(
        tx(
          '拟合阈值必须严格递增，请检查约束',
          'Fitted thresholds must increase strictly. Check the constraints.',
        ),
      )
  const [chi, df, p, cfi, tli, rmsea, rmseaLower, rmseaUpper, srmr, aic, bic] = fit.stats
  return {
    /**
     * Model name or number.
     *
     * 模型名称或序号。
     */
    name: spec.title,
    /**
     * Estimation method.
     *
     * 估计方法。
     */
    estimator,
    /**
     * Number of complete observations.
     *
     * 完整观测数。
     */
    n: sample.n,
    /**
     * Observed variables in diagnostic matrix order.
     *
     * 按诊断矩阵顺序排列的观测变量。
     */
    variables: names.slice(0, design.groups[0].p),
    /**
     * Whether optimization converged. Nonconvergence throws before inference.
     *
     * 优化是否收敛。未收敛时在推断前抛出异常。
     */
    converged: true,
    /**
     * Largest absolute component of the final gradient per observation in independent coordinates.
     *
     * 独立参数坐标下，每条观测平均目标函数梯度分量的最终最大绝对值。
     */
    maxGradient: Math.max(0, ...fit.gradient.map(Math.abs)),
    /**
     * Fit measures with estimator-specific test corrections.
     *
     * 按估计方法校正检验的拟合指标。
     */
    fit: {
      /**
       * Model chi-square statistic.
       *
       * 模型卡方统计量。
       */
      chi,
      /**
       * Model degrees of freedom.
       *
       * 模型自由度。
       */
      df,
      /**
       * Upper-tail probability, unavailable for zero degrees of freedom.
       *
       * 右尾概率，自由度为零时不可用。
       */
      p,
      /**
       * Comparative fit index.
       *
       * 比较拟合指数。
       */
      cfi,
      /**
       * Tucker–Lewis index.
       *
       * Tucker–Lewis 指数。
       */
      tli,
      /**
       * Root mean square error of approximation.
       *
       * 近似误差均方根。
       */
      rmsea,
      /**
       * Lower 90% confidence limit for RMSEA.
       *
       * RMSEA 的 90% 置信下限。
       */
      rmseaLower,
      /**
       * Upper 90% confidence limit for RMSEA.
       *
       * RMSEA 的 90% 置信上限。
       */
      rmseaUpper,
      /**
       * Standardized root mean square residual.
       *
       * 标准化残差均方根。
       */
      srmr,
      /**
       * Akaike information criterion, NaN for WLSMV.
       *
       * 赤池信息准则，WLSMV 下为 NaN。
       */
      aic,
      /**
       * Bayesian information criterion, NaN for WLSMV.
       *
       * 贝叶斯信息准则，WLSMV 下为 NaN。
       */
      bic,
    },
    /**
     * Coefficients in original units. Fixed terms have no sampling inference.
     *
     * 原始单位下的参数。固定参数不做抽样推断。
     */
    parameters: design.groups[0].parameters.map((t, i) => {
      const { lhs, op, rhs = '', label } = rows[i]
      return {
        /**
         * Factor, outcome or first variable.
         *
         * 因子、因变量或第一个变量。
         */
        lhs,
        /**
         * Operator as in SemTerm.
         *
         * 与 SemTerm 一致的运算符。
         */
        op,
        /**
         * Second operand, empty for means or intercepts.
         *
         * 右侧变量或阈值编号，均值和截距为空字符串。
         */
        rhs,
        /**
         * Shared parameter name, if assigned.
         *
         * 指定的参数标签。
         */
        label,
        /**
         * Whether the value was held constant.
         *
         * 是否固定取值。
         */
        fixed: t.id < 0,
        ...interval(estimate(t, fit.x), t.id < 0 ? NaN : Math.sqrt(fit.vcov[t.id][t.id])),
      }
    }),
    /**
     * Constraints imposed during estimation, if any.
     *
     * 拟合过程中施加的参数约束（如有）。
     */
    constraints: model.mapping?.targets.map(({ label, expression, id }) => ({
      /**
       * Target parameter label.
       *
       * 目标参数标签。
       */
      label,
      /**
       * Arithmetic expression enforced at each evaluation.
       *
       * 每次计算时都须满足的算术表达式。
       */
      expression,
      /**
       * Target value at the optimum.
       *
       * 最优解处的目标参数值。
       */
      estimate: fit.x[id],
    })),
    ...inference(fit, spec.model.defined, spec.model.wald),
    /**
     * Residual matrices, admissibility checks and applicable score tests.
     *
     * 残差矩阵、解的恰当性及适用的得分检验。
     */
    diagnostics: diagnostics(fit, sample, names, estimator, scoreTests),
  }
}

/**
 * Estimates, fit and diagnostics for one model.
 *
 * 单个模型的参数估计、拟合及诊断。
 * @useDeclaredType
 */
export type SemFit = ReturnType<typeof semOutput>

/**
 * Models fitted to one sample and pairwise changes in fit.
 *
 * 同一样本上各模型的拟合结果及两两比较。
 */
export interface SemComparison {
  /**
   * Fits in input order.
   *
   * 按输入顺序排列的模型结果。
   */
  models: SemFit[]
  /**
   * Changes from the model with fewer degrees of freedom, in input order for ties.
   *
   * 相对于自由度较小模型的变化，自由度相同时按输入顺序比较。
   */
  comparisons: ReturnType<typeof pairwise>
}

export function* compareSemPlan(source: Source, models: readonly SemModel[]): Plan<SemComparison> {
  if (!Array.isArray(models) || !models.length)
    throw new RangeError(tx('请提供至少一个模型', 'Supply at least one model.'))
  const specs = models.map(specification)
  const { variables, estimator, meanStructure } = specs[0]
  const titles = specs.map((s) => s.title)
  uniqueVariables(titles)
  if (
    specs.some(
      (s) =>
        s.estimator !== estimator ||
        s.meanStructure !== meanStructure ||
        s.variables.length !== variables.length ||
        !s.variables.every((v) => variables.includes(v)),
    )
  )
    throw new RangeError(
      tx(
        '比较模型须使用相同的观测变量、估计方法和均值结构',
        'Models must use the same observed variables, estimator and mean structure.',
      ),
    )
  const { sample, fit } = yield* prepareSemData(source, specs[0])
  const fits: Fit[] = []
  const results = specs.map((spec) => {
    const model = compile(spec, variables, sample)
    const fitted = fit(model)
    fits.push(fitted)
    return semOutput(spec, model, fitted, sample)
  })
  return {
    models: results,
    comparisons: pairwise(
      fits,
      titles,
      estimator,
      specs.map((s) => s.latent),
      results.map((r) => r.diagnostics.identified),
      specs.map((s) => s.model.constraints),
    ),
  }
}

/**
 * Fit a custom single-group structural equation model.
 *
 * 拟合自定义单组结构方程模型。
 *
 * @param rows - Individual records or, for ML only, sample moments. Only complete records enter the fit.
 *
 * 个体记录或仅适用于 ML 的样本矩。使用个体记录时仅纳入完整记录。
 *
 * @param model - Specify paths and parameters. Use `constraints` to restrict parameters during fitting,
 * `defined` to derive effects and `wald` to test expressions jointly.
 *
 * 指定路径和参数。用 `constraints` 约束拟合参数，用 `defined` 定义派生效应，用 `wald` 联合检验表达式。
 *
 * @returns Fit statistics, estimates and requested tests. Check `diagnostics` before interpreting estimates.
 *
 * 拟合指标、估计值及指定的检验。解读估计值前先查看 `diagnostics`。
 */
export function fitSem(rows: Source, model: SemModel): SemFit {
  return runSync(compareSemPlan(rows, [model])).models[0]
}

/**
 * Compare competing models fitted to the same sample.
 *
 * 比较在同一样本上拟合的竞争模型。
 *
 * @param rows - Individual records filtered to complete cases, or sample moments for ML.
 *
 * 个体记录，拟合时仅保留完整记录。使用 ML 时也可传入样本矩。
 *
 * @param models - Distinctly named models with the same observed variables, estimator and mean structure.
 *
 * 名称互不重复的模型，须使用相同的观测变量、估计方法和均值结构。
 *
 * @returns Fits in input order in `models`. `comparisons` gives pairwise changes and, for verified
 * nested models with an admissible correction, difference tests.
 *
 * `models` 按输入顺序给出各模型结果，`comparisons` 给出两两比较的指标变化，仅在确认嵌套且校正有效时提供差异检验。
 */
export function compareSem(rows: Source, models: readonly SemModel[]): SemComparison {
  return runSync(compareSemPlan(rows, models))
}
