import { tx } from '../../locale.ts'
import type { Plan } from '../parallel/jobs.ts'
import { runSync } from '../parallel/sync.ts'
import { bootstrap } from './bootstrap.ts'
import { standardize, type CfaInput, type SemInput, type LatentInput } from './data.ts'
import { likelihoodDifference } from './measures.ts'
import { fitNormal, normalContext, type ModelFit } from './normal.ts'
import { checkReleases, meanPairs } from './partial.ts'
import { pathComparisons } from './pathInference.ts'
import { alignPathScales } from './pathOptions.ts'
import { coefficients, meanDifferences, measurementQuality, pathResults } from './results.ts'
import { fitOrdinal, ordinalContext, ordinalDifference } from './weighted.ts'

export type { CfaInput, SemInput, LatentInput } from './data.ts'
/**
 * Receive a message describing the current model fitting step.
 *
 * 接收当前模型拟合步骤的提示信息。
 *
 * @inline
 */
type Progress = (
  /**
   * Current model or hypothesis test.
   *
   * 当前拟合的模型或正在进行的假设检验。
   */
  label: string,
) => void
type Result<T> = T extends Plan<infer R> ? R : never
type Fit = ReturnType<typeof fitNormal> | ReturnType<typeof fitOrdinal>
function* prepare(input: LatentInput) {
  const data = standardize(input)
  if (input.kind === 'sem') alignPathScales(input, data)
  if (input.estimator === 'WLSMV') {
    const ctx = yield* ordinalContext(data)
    return {
      data,
      samples: ctx.samples,
      fit: (model: LatentInput, step = 0): Fit => fitOrdinal(model, ctx, step),
    }
  }
  const ctx = normalContext(data, input.estimator === 'MLR')
  return {
    data,
    samples: ctx.samples,
    fit: (model: LatentInput, step = 0): Fit => fitNormal(model, ctx, step),
  }
}

function optional<T>(run: () => T) {
  try {
    return run()
  } catch (error) {
    if (!(error instanceof Error) || error instanceof TypeError || error instanceof ReferenceError)
      throw error
    return undefined
  }
}
function comparison(first: Fit, next: Fit) {
  if ('deltas' in first && 'deltas' in next) return ordinalDifference(first, next)
  return likelihoodDifference(first.test, next.test)
}
function row(fit?: ModelFit) {
  return fit ? [fit.proper ? 2 : 1, ...fit.stats] : [0, ...Array<number>(11).fill(NaN)]
}

function* cfa(input: CfaInput, progress: Progress) {
  if (input.meanStructure !== undefined) {
    if (typeof input.meanStructure !== 'boolean' || input.estimator === 'WLSMV')
      throw new RangeError(
        tx(
          '均值结构仅适用于 ML 或 MLR，请指定布尔值',
          'Use a boolean meanStructure only with ML or MLR.',
        ),
      )
    if (!input.meanStructure && (input.fiml || input.groups.length > 1))
      throw new RangeError(
        tx('多组 CFA 和 FIML 需要均值结构', 'Multigroup CFA and FIML require a mean structure.'),
      )
  }
  const { data, samples, fit } = yield* prepare(input)
  if (input.release !== undefined) {
    const levels = 'cuts' in samples[0] ? samples[0].cuts.map((cuts) => cuts.length + 1) : []
    const last = input.steps.at(-1) ?? 0
    checkReleases(
      input.release,
      input.groups.length,
      input.sizes,
      levels,
      levels.length && last > 1 ? last - 1 : last,
    )
  }
  const target = fit(input)
  const { loadings, covariances } = coefficients(target, data, true)
  const quality = measurementQuality(target, input.sizes, samples, loadings)
  const steps: {
    /**
     * Invariance level code from `CfaInput.steps`.
     *
     * `CfaInput.steps` 中指定的等价性检验层级编号。
     */
    level: number
    /**
     * Constrained model status and fit indices in the same order as `CfaResult.fit`.
     *
     * 约束模型的拟合状态和拟合指标，顺序同 `CfaResult.fit`。
     */
    fit: number[]
    /**
     * Difference test against the preceding model, in order of Δχ², Δdf and p.
     *
     * 与上一层模型比较的差异检验结果，依次为 Δχ²、Δdf 和 p 值。
     */
    diff: number[]
  }[] = []
  let single: number[] | undefined
  if (input.compare && input.sizes.length > 1) {
    progress(tx('拟合单因子竞争模型', 'Fitting the one-factor alternative'))
    single = row(optional(() => fit({ ...input, sizes: [data.p] })))
  }
  let previous = target,
    means: number[][] = [],
    pairwiseMeans: number[][] = [],
    unstable = false
  for (const level of input.steps) {
    progress(
      tx(
        '检验测量等价性 {0} / {1}',
        'Testing measurement invariance {0} / {1}',
        level,
        input.steps.at(-1),
      ),
    )
    const next = optional(() => fit(input, level))
    const diff =
      previous.proper && next?.proper ? optional(() => comparison(previous, next)) : undefined
    steps.push({ level, fit: row(next), diff: diff ?? [NaN, NaN, NaN] })
    if (!next) break
    if (level === (input.estimator === 'WLSMV' ? 3 : 2)) {
      means = meanDifferences(next, data)
      if (means.length) pairwiseMeans = meanPairs(next, next.model.groups, data.scale)
      // Sparse binary anchors can leave the scale weakly identified outside the reference group.
      unstable = input.estimator === 'WLSMV' && means.some((r) => r[3] > 10)
    }
    previous = next
  }
  return {
    /**
     * Number of observations retained in each group.
     *
     * 各组纳入分析的观测数。
     */
    n: samples.map((s) => s.n),
    /**
     * Model status, χ², df, p, CFI, TLI, RMSEA, its 90% confidence limits, SRMR, AIC and BIC.
     *
     * 依次为拟合状态、χ²、自由度、p 值、CFI、TLI、RMSEA 及其 90% 置信区间上下限、SRMR、AIC 和 BIC。
     */
    fit: row(target),
    /**
     * Each row gives the group, factor, item, loading, standard error, z, p and standardized loading.
     *
     * 每行依次给出组别、因子、题目、载荷、标准误、z 值、p 值和标准化载荷。
     */
    loadings,
    /**
     * Each row gives the group, two factor indices and their estimated correlation.
     *
     * 每行依次给出组别、两个因子编号和估计的因子相关系数。
     */
    correlations: covariances,
    ...quality,
    /**
     * One-factor alternative in the same format as `fit`, or `undefined` if omitted.
     *
     * 单因子竞争模型的拟合结果，格式同 `fit`。未做比较时为 `undefined`。
     */
    single,
    /**
     * Invariance tests in fitting order, ending at the first failed fit.
     *
     * 按拟合顺序排列的等价性检验结果，遇到拟合失败的模型即停止。
     */
    steps,
    /**
     * Each row gives the group, factor, mean difference from the first group under scalar invariance,
     * standard error, z, p and 95% confidence limits.
     *
     * 每行依次给出组别、因子、强等价模型下相对首组的因子均值差、标准误、z 值、p 值和 95% 置信区间上下限。
     */
    means,
    /**
     * Under scalar or partial scalar invariance, each row gives the group, subtracted group, factor,
     * mean difference, SE, z, p and 95% limits, the first group's latent SD, then the same six
     * statistics for the difference standardized by that SD.
     *
     * 强等价或部分强等价下，每行依次给出组别、减去的组别、因子、均值差、标准误、z 值、p 值、
     * 95% 置信区间上下限、首组潜标准差，以及按此标准差标准化后的同一组六项统计量。
     */
    pairwiseMeans,
    /**
     * True if any WLSMV latent mean difference has a standard error above 10.
     *
     * 使用 WLSMV 时，若任一潜变量均值差的标准误大于 10，则为 `true`。
     */
    unstable,
  }
}

function* sem(input: SemInput, progress: Progress) {
  const { data, samples, fit } = yield* prepare(input)
  const target = fit(input)
  if (!target.proper)
    throw new Error(
      tx(
        '结构模型出现不恰当解，请检查负方差、强相关和模型设定',
        'Improper solution. Check for negative variances, high correlations or model misspecification',
      ),
    )
  const result = pathResults(input, target, data)
  const measurement = coefficients(target, data, false)
  let lrt: number[] | undefined
  let free: Fit | undefined = target
  if (input.equalPaths?.length) {
    progress(tx('检验指定的路径约束', 'Testing the specified path constraints'))
    free = optional(() => fit({ ...input, equalPaths: undefined }))
    if (free?.proper) {
      const baseline = free
      lrt = optional(() => comparison(baseline, target))
    } else free = undefined
  } else if (samples.length > 1) {
    progress(tx('检验组间路径差异', 'Testing path differences across groups'))
    const equal = optional(() => fit(input, 1))
    if (equal?.proper) lrt = optional(() => comparison(target, equal))
  }
  const boot = input.B ? yield* bootstrap(input, data, target, samples, progress) : undefined
  return {
    /**
     * Number of observations retained in each group.
     *
     * 各组纳入分析的观测数。
     */
    n: samples.map((s) => s.n),
    /**
     * χ², df, p, CFI, TLI, RMSEA, its 90% confidence limits, SRMR, AIC and BIC, in that order.
     *
     * 依次为 χ²、自由度、p 值、CFI、TLI、RMSEA 及其 90% 置信区间上下限、SRMR、AIC 和 BIC。
     */
    fit: target.stats,
    ...measurement,
    ...result,
    ...pathComparisons(input, free, data),
    /**
     * Joint test against free paths as Δχ², Δdf and p, for the specified blocks or by default
     * all paths across groups. Unavailable values are `NaN`.
     *
     * 将指定约束与自由路径模型比较，默认检验全部路径跨组相等。依次为 Δχ²、Δdf 和 p 值。
     * 无法计算的值为 `NaN`。
     */
    lrt: lrt ?? [NaN, NaN, NaN],
    /**
     * Bootstrap results for paths and effects, or `undefined` when resampling is disabled.
     *
     * 路径和效应的 Bootstrap 结果。未重抽样时为 `undefined`。
     */
    boot,
  }
}

/**
 * CFA fit, loadings, factor correlations, measurement quality and invariance tests.
 * Group, factor and item indices start at 1. The first value in each fit vector is 2 for a proper
 * solution, 1 for an improper solution or 0 if the model could not be fitted.
 *
 * CFA 的拟合指标、因子载荷、因子相关、测量质量和等价性检验结果。
 * 组别、因子和题目从 1 开始编号。每个拟合向量的首个值表示拟合状态，
 * 2 为恰当解，1 为不恰当解，0 为拟合失败。
 * @useDeclaredType
 */
export type CfaResult = Result<ReturnType<typeof cfa>>
/**
 * SEM fit, coefficients, effects and group comparisons. Result indices start at 1.
 * Each row of `paths` or `effects` lists the group and term indices, estimate, standard error,
 * z, p, 95% confidence limits and standardized estimate.
 *
 * SEM 的拟合指标、系数、效应和组间比较结果。结果索引从 1 开始。
 * `paths` 或 `effects` 每行依次给出组别编号、路径或效应编号、估计值、标准误、
 * z 值、p 值、95% 置信区间上下限和标准化估计值。
 * @useDeclaredType
 */
export type SemResult = Result<ReturnType<typeof sem>>

/**
 * Fit a measurement model and run the requested invariance tests.
 *
 * 拟合测量模型，并按指定层级检验测量等价性。
 *
 * @param input - The `input` from `prepareCfa`, including item columns grouped by sample.
 *
 * `prepareCfa` 返回的 `input`，含按组整理的题目列。
 *
 * @param progress - Optional callback receiving messages as fitting and invariance tests begin.
 *
 * 可选回调，在拟合与各级等价性检验开始时接收进度提示。
 *
 * @returns CFA fit, measurement estimates and invariance results with one-based group, factor and item indices.
 *
 * CFA 拟合指标、测量参数估计值及等价性检验结果。组别、因子和题目从 1 开始编号。
 */
export function latentModel(input: CfaInput, progress?: Progress): CfaResult
/**
 * Fit a structural model and estimate direct, indirect and total effects.
 *
 * 拟合结构模型，估计直接效应、间接效应和总效应。
 *
 * @param input - The `input` from `prepareSem`, including observed columns and indexed paths.
 *
 * `prepareSem` 返回的 `input`，含观测变量列和路径索引。
 *
 * @param progress - Optional callback receiving fitting and resampling progress messages.
 *
 * 可选回调，接收拟合与重抽样进度提示。
 *
 * @returns SEM fit and estimates with one-based group, path and effect indices.
 *
 * SEM 拟合指标和估计值。组别、路径和效应从 1 开始编号。
 */
export function latentModel(input: SemInput, progress?: Progress): SemResult
/**
 * Fit CFA or SEM according to `input.kind`.
 *
 * 按 `input.kind` 拟合 CFA 或 SEM。
 *
 * @param input - Prepared model and grouped columns from `prepareCfa` or `prepareSem`.
 *
 * `prepareCfa` 或 `prepareSem` 整理的模型与分组列数据。
 *
 * @param progress - Optional callback receiving a message at each fitting stage.
 *
 * 可选回调，接收各拟合阶段的进度提示。
 *
 * @returns A `CfaResult` for `'cfa'` or a `SemResult` for `'sem'`.
 *
 * `'cfa'` 返回 `CfaResult`，`'sem'` 返回 `SemResult`。
 */
export function latentModel(input: LatentInput, progress?: Progress): CfaResult | SemResult
export function latentModel(input: LatentInput, progress?: Progress) {
  return runSync(latentPlan(input, progress))
}

export function* latentPlan(
  input: LatentInput,
  progress: Progress = () => {},
): Plan<CfaResult | SemResult> {
  progress(
    input.estimator === 'WLSMV'
      ? tx('估计阈值与有序题相关', 'Estimating thresholds and ordinal correlations')
      : tx('估计模型与样本矩', 'Estimating the model and sample moments'),
  )
  return input.kind === 'cfa' ? yield* cfa(input, progress) : yield* sem(input, progress)
}
