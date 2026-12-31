import { adjustPValues } from '../../distributions.ts'
import { tx } from '../../locale.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { runSync } from '../parallel/sync.ts'
import type { SemFit } from './advanced.ts'
import { latentColumns } from './columns.ts'
import {
  checkParameters,
  standardize,
  type Data,
  type Edge,
  type Estimator,
  type SemInput,
} from './data.ts'
import { interval } from './expressions.ts'
import { likelihoodDifference } from './measures.ts'
import { fitNormal, normalContext, type ModelFit } from './normal.ts'
import { pathGradients } from './pathInference.ts'
import { fitOrdinal, ordinalContext, ordinalDifference } from './weighted.ts'

/**
 * Multiple indicators and multiple causes (MIMIC) model with optional uniform DIF.
 *
 * 可检验一致性差异项目功能（DIF）的多指标多原因（MIMIC）模型。
 */
export interface MimicOptions {
  /**
   * At least three distinct items per factor. The first loading fixes its scale.
   *
   * 每个因子至少指定三道题，题目不能重复。首题载荷固定为 1。
   */
  factors: Readonly<Record<string, readonly string[]>>
  /**
   * Numeric predictors of every factor, modeled jointly. WLSMV treats them as continuous.
   *
   * 共同预测全部因子的数值变量，允许相互相关。WLSMV 将其视作连续变量。
   */
  causes: readonly string[]
  /**
   * Direct effects to estimate together. Leave at least one item per factor and cause as an anchor.
   *
   * 同时估计的直接效应。对每个因子和每个原因变量，须保留至少一道锚题。
   */
  dif?: readonly {
    /**
     * Item receiving a direct effect.
     *
     * 接受直接效应的题目。
     */
    item: string
    /**
     * Predictor of the item after accounting for the factor.
     *
     * 控制因子后直接预测题目的原因变量。
     */
    cause: string
  }[]
  /**
   * ML or MLR (default) for continuous items, WLSMV for binary or ordinal items.
   *
   * 连续题用 ML 或 MLR（默认），二分类或有序题用 WLSMV。
   */
  estimator?: Estimator
}

const invalid = () =>
  new RangeError(
    tx(
      '请检查 MIMIC 的因子、原因变量和直接效应',
      'Check the MIMIC factors, causes and direct effects.',
    ),
  )

function prepare(options: MimicOptions) {
  if (
    !options ||
    typeof options !== 'object' ||
    Object.keys(options).some((key) => !['factors', 'causes', 'dif', 'estimator'].includes(key))
  )
    throw invalid()
  const { factors, estimator = 'MLR' } = options
  if (
    !factors ||
    typeof factors !== 'object' ||
    Array.isArray(factors) ||
    !Object.keys(factors).length ||
    !Array.isArray(options.causes) ||
    !options.causes.length ||
    (options.dif !== undefined && !Array.isArray(options.dif)) ||
    !['ML', 'MLR', 'WLSMV'].includes(estimator)
  )
    throw invalid()
  const causes: readonly string[] = options.causes
  const dif: NonNullable<MimicOptions['dif']> = options.dif ?? []
  const blocks = Object.entries(factors)
  if (blocks.some(([, items]) => !Array.isArray(items) || items.length < 3))
    throw new RangeError(
      tx('MIMIC 的每个因子至少需要三道题', 'Each MIMIC factor needs at least three items.'),
    )
  const items = blocks.flatMap(([, block]) => block)
  const variables = [...items, ...causes]
  const names = [...variables, ...Object.keys(factors)]
  if (names.some((v) => typeof v !== 'string' || !v.trim())) throw invalid()
  uniqueVariables(names)
  const pairs = (keys: readonly string[]) =>
    keys.flatMap((a, i) => keys.slice(i + 1).map((b): Edge => [names.indexOf(a), names.indexOf(b)]))
  checkParameters(
    names.length +
      causes.length * blocks.length +
      dif.length +
      (causes.length * (causes.length - 1) + blocks.length * (blocks.length - 1)) / 2,
  )
  const direct = new Map(causes.map((cause) => [cause, new Set<string>()]))
  const extra = dif.map((term): Edge => {
    if (
      !term ||
      typeof term !== 'object' ||
      Object.keys(term).some((key) => key !== 'item' && key !== 'cause')
    )
      throw invalid()
    const { item, cause } = term
    const group = direct.get(cause)
    if (!items.includes(item) || !group || group.has(item)) throw invalid()
    group.add(item)
    return [items.indexOf(item), variables.indexOf(cause)]
  })
  const anchors = blocks.flatMap(([factor, block]) =>
    causes.map((cause) => {
      const retained = block.filter((item) => !direct.get(cause)?.has(item))
      if (!retained.length)
        throw new RangeError(
          tx(
            '因子 {0} 须为 {1} 至少保留一道无直接效应的锚题',
            'Leave at least one anchor item on {0} without a direct effect from {1}.',
            factor,
            cause,
          ),
        )
      return {
        /**
         * Factor measured by the anchor items.
         *
         * 锚题测量的因子。
         */
        factor,
        /**
         * Predictor with no direct effect on these items.
         *
         * 对这些题目无直接效应的原因变量。
         */
        cause,
        /**
         * Items serving as anchors for this predictor.
         *
         * 对该原因变量保留的锚题。
         */
        items: retained,
      }
    }),
  )
  const paths = anchors.map(({ factor, cause }): Edge => [
    names.indexOf(factor),
    variables.indexOf(cause),
  ])
  return {
    variables,
    anchors,
    extra,
    paths,
    dif,
    estimator,
    sizes: blocks.map(([, block]) => block.length),
    covariances: [...pairs(causes), ...pairs(Object.keys(factors))],
    ordinal: estimator === 'WLSMV' ? items.length : 0,
  }
}

export function mimicVariables(options: MimicOptions) {
  return prepare(options).variables
}

function output(spec: ReturnType<typeof prepare>, fit: ModelFit, data: Data, test?: number[]) {
  if (!fit.proper)
    throw new Error(
      tx(
        'MIMIC 模型出现不恰当解，请检查因子、锚题和残差方差',
        'Improper MIMIC solution. Check factors, anchors and residual variances.',
      ),
    )
  const { anchors, dif, estimator } = spec
  const { scale, n } = data
  const { cov } = fit.fits[0]
  const { inference } = pathGradients(fit, 0, data)
  const paths = fit.model.groups[0].paths.map((term) => {
    const { i, j, id } = term
    const ratio = scale[i] / scale[j]
    const se = Math.sqrt(fit.vcov[id][id]) * ratio
    if (!(se > 0 && Number.isFinite(se)))
      throw new Error(
        tx(
          'MIMIC 路径的标准误异常，请检查锚题和模型识别',
          'Invalid MIMIC path standard error. Check anchors and identification.',
        ),
      )
    const standardized = fit.x[id] * Math.sqrt(cov[j][j] / cov[i][i])
    const [standardizedSE, low, high] = inference(j, i, standardized, id)
    const standardizedCI: [number, number] = [low, high]
    return {
      ...interval(fit.x[id] * ratio, se),
      /**
       * Coefficient standardized by the fitted marginal standard deviations.
       *
       * 按模型估计的边际标准差标准化的系数。
       */
      standardized,
      /**
       * Delta-method standard error including variation in the fitted scales.
       *
       * 按 Delta 法计算的标准化系数标准误，计入估计尺度的不确定性。
       */
      standardizedSE,
      /**
       * Pointwise 95% confidence interval for the standardized coefficient.
       *
       * 标准化系数的逐项 95% 置信区间。
       */
      standardizedCI,
    }
  })
  const direct = paths.slice(anchors.length)
  const adjusted = adjustPValues(
    direct.map(({ p }) => p),
    'holm',
  )
  const [chi, df, p, cfi, tli, rmsea, rmseaLower, rmseaUpper, srmr, aic, bic] = fit.stats
  const measures: SemFit['fit'] = {
    chi,
    df,
    p,
    cfi,
    tli,
    rmsea,
    rmseaLower,
    rmseaUpper,
    srmr,
    aic,
    bic,
  }
  return {
    /**
     * Complete observations used for both fits.
     *
     * 两个模型共用的完整记录数。
     */
    n,
    /**
     * Estimator used in both models.
     *
     * 两个模型使用的估计方法。
     */
    estimator,
    /**
     * Fit of the model including all specified direct effects.
     *
     * 纳入全部指定直接效应后的模型拟合指标。
     */
    fit: measures,
    /**
     * Factor regressions adjusted for all other causes.
     *
     * 控制其他原因变量后，各原因变量对因子的回归系数。
     */
    effects: anchors.map(({ factor, cause }, i) => ({
      /**
       * Latent outcome.
       *
       * 潜在因变量。
       */
      factor,
      /**
       * Observed predictor.
       *
       * 观测预测变量。
       */
      cause,
      ...paths[i],
    })),
    /**
     * Direct effects conditional on the factor and other causes. For WLSMV the outcome is the latent item response.
     *
     * 控制因子及其他原因变量后的题目直接效应。WLSMV 的因变量为题目潜在反应。
     */
    dif: dif.map(({ item, cause }, i) => ({
      /**
       * Item tested for uniform DIF.
       *
       * 检验一致性 DIF 的题目。
       */
      item,
      /**
       * Predictor of the item.
       *
       * 题目的预测变量。
       */
      cause,
      ...direct[i],
      /**
       * Holm-adjusted p-value across the specified DIF tests.
       *
       * 在全部指定 DIF 检验中按 Holm 法校正的 p 值。
       */
      holm: adjusted[i],
    })),
    /**
     * Items with a zero direct effect for each factor and cause.
     *
     * 对每个因子和每个原因变量，列出直接效应固定为零的题目。
     */
    anchors,
    /**
     * Joint difference test against no direct effects. Omitted if none were specified or the restricted fit is improper.
     *
     * 与无直接效应模型的联合差异检验。未指定直接效应或约束模型解不恰当时省略。
     */
    difference: test
      ? {
          /**
           * Difference statistic with the estimator's correction. NaN if the correction is invalid.
           *
           * 按估计方法校正的差异统计量，校正无效时为 NaN。
           */
          chi: test[0],
          /**
           * Number of direct effects constrained to zero.
           *
           * 直接效应固定为零的个数。
           */
          df: test[1],
          /**
           * Upper-tail probability.
           *
           * 右尾概率。
           */
          p: test[2],
        }
      : undefined,
  }
}

/**
 * MIMIC fit, cause effects and uniform DIF tests.
 *
 * MIMIC 拟合指标、原因变量效应及一致性 DIF 检验。
 * @useDeclaredType
 */
export type MimicFit = ReturnType<typeof output>

export function* mimicPlan(rows: readonly Observation[], options: MimicOptions) {
  const spec = prepare(options)
  const { variables, ordinal, sizes, estimator, paths, extra, covariances } = spec
  if (!Array.isArray(rows))
    throw new RangeError(tx('MIMIC 需要个体记录', 'MIMIC requires individual observations.'))
  const { groups } = latentColumns(rows, variables, undefined, false, ordinal, false)
  const base: SemInput = {
    kind: 'sem',
    sizes,
    groups,
    estimator,
    paths,
    covariances,
    fiml: false,
    effects: [],
    B: 0,
    seed: 2026,
  }
  const model = { ...base, paths: [...paths, ...extra] }
  const data = standardize(model)
  if (ordinal) {
    const ctx = yield* ordinalContext(data)
    const fitted = fitOrdinal(model, ctx)
    const nullFit = extra.length ? fitOrdinal(base, ctx) : undefined
    return output(
      spec,
      fitted,
      data,
      nullFit?.proper ? ordinalDifference(fitted, nullFit) : undefined,
    )
  }
  const ctx = normalContext(data, estimator === 'MLR')
  const fitted = fitNormal(model, ctx)
  const nullFit = extra.length ? fitNormal(base, ctx) : undefined
  return output(
    spec,
    fitted,
    data,
    nullFit?.proper ? likelihoodDifference(fitted.test, nullFit.test) : undefined,
  )
}

/**
 * Regress each factor on all observed covariates and test selected direct effects for uniform DIF.
 * Factor disturbances may covary. WLSMV uses the Delta scale for the latent item responses.
 *
 * 用全部观测协变量预测每个因子，检验指定的直接效应以考察一致性差异项目功能（DIF）。
 * 因子残差允许相关。WLSMV 对题目潜在反应采用 Delta 定标。
 *
 * @param rows - Individual records with numeric items and covariates. Only complete rows enter the fit.
 *
 * 含数值题目得分和协变量的个体记录。仅使用完整记录拟合。
 *
 * @param options - Factor indicators, covariates and optional direct paths from covariates to items.
 *
 * 因子指标、协变量及可选的协变量到题目的直接路径。
 *
 * @returns Factor regressions in `effects`, item effects with Holm-adjusted p-values in `dif`, and a joint test when available.
 *
 * `effects` 给出因子回归结果，`dif` 给出题目直接效应和 Holm 校正的 p 值。可计算时还提供联合检验。
 */
export function fitMimic(rows: readonly Observation[], options: MimicOptions): MimicFit {
  return runSync(mimicPlan(rows, options))
}
