import { tx } from '../../locale.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import type { Plan } from '../parallel/jobs.ts'
import { runSync } from '../parallel/sync.ts'
import type { SemFit } from './advanced.ts'
import { latentColumns } from './columns.ts'
import {
  checkParameters,
  standardize,
  type CfaInput,
  type Data,
  type Estimator,
  type Moments,
} from './data.ts'
import { likelihoodDifference } from './measures.ts'
import { design, sequence, type Design, type Model } from './model.ts'
import { fitNormal, normalContext } from './normal.ts'
import { cfaReleases, cfaSteps, meanPairs, type CfaRelease } from './partial.ts'
import { subset } from './patterns.ts'
import { invarianceLevels } from './prepare.ts'
import { fitOrdinal, ordinalContext, ordinalDifference } from './weighted.ts'

type Level = (typeof invarianceLevels)[number]

/**
 * Measurement occasions for the same participants in a wide table.
 *
 * 同一批被试的多次测量，每名被试占一行。
 */
export interface LongitudinalOptions {
  /**
   * At least two waves. Use the same factor names and match three or more indicators per factor by position.
   * Give every observed column a distinct name. The first indicator sets the continuous factor scale.
   *
   * 至少两个波次。各波次使用相同的因子名，每个因子至少三题，按位置配对。
   * 各观测列名须互不重复。连续题以首题定标。
   */
  waves: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>
  /**
   * Wave with zero latent means in the scalar model. Defaults to the first wave.
   *
   * 强等价模型下潜均值固定为零的波次，默认为首波。
   */
  reference?: string
  /**
   * ML or MLR (default) for continuous items. WLSMV uses Theta scaling and matching categories across waves.
   *
   * 连续题使用 ML 或 MLR（默认）。WLSMV 使用 Theta 参数化，要求同一题各波次的类别一致。
   */
  estimator?: Estimator
  /**
   * Highest level to fit, strict by default. Binary items require joint threshold and loading tests.
   *
   * 拟合的最高层级，默认为严格等价。含二分类题时须联合检验阈值和载荷。
   */
  invariance?: Level
  /**
   * Release equalities by the actual column name at a nonreference wave.
   * Retain two anchors per factor with shared loadings and, from scalar invariance, intercepts.
   *
   * 按非参照波次的实际列名释放相等约束。每个因子至少保留两道载荷相等的锚题，
   * 强等价及以上还须保持这些题目的截距相等。
   */
  release?: readonly Omit<CfaRelease, 'group'>[]
}

function inference([estimate, se, z, p, lower, upper]: number[]) {
  return {
    /**
     * Estimated contrast.
     *
     * 估计的差值。
     */
    estimate,
    /**
     * Joint-model standard error.
     *
     * 联合模型下的标准误。
     */
    se,
    /**
     * Wald z statistic.
     *
     * Wald z 统计量。
     */
    z,
    /**
     * Two-sided test of a zero difference.
     *
     * 差值为零的双侧检验 p 值。
     */
    p,
    /**
     * Lower 95% confidence limit.
     *
     * 95% 置信区间下限。
     */
    lower,
    /**
     * Upper 95% confidence limit.
     *
     * 95% 置信区间上限。
     */
    upper,
  }
}

/**
 * Joint model fit, nested comparisons and latent mean differences across waves.
 *
 * 各波次的联合模型拟合结果、嵌套模型比较与潜均值差。
 */
export interface LongitudinalFit {
  /**
   * Participants with complete records across all waves.
   *
   * 所有波次记录完整的被试数。
   */
  n: number
  /**
   * Estimator for all levels.
   *
   * 各层级使用的估计方法。
   */
  estimator: Estimator
  /**
   * Wave used to scale latent mean differences.
   *
   * 标准化潜均值差所用的参照波次。
   */
  reference: string
  /**
   * Wave names with the reference first.
   *
   * 波次名称，参照波次排在首位。
   */
  waves: string[]
  /**
   * Models fitted to the same participants in order of increasing constraints.
   *
   * 按约束从少到多在同一批被试上拟合的模型。
   */
  steps: {
    /**
     * Invariance level, with threshold tests only when they add restrictions.
     *
     * 等价层级，单独检验阈值须能增加约束。
     */
    level: Level | 'thresholds'
    /**
     * Whether the fitted covariance matrices are admissible.
     *
     * 拟合的协方差矩阵是否恰当。
     */
    proper: boolean
    /**
     * Fit measures with estimator-specific corrections.
     *
     * 按估计方法校正的拟合指标。
     */
    fit: SemFit['fit']
    /**
     * Test against the preceding level, omitted for improper solutions or unavailable corrections.
     *
     * 与上一层级的差异检验，解不恰当或校正不可用时省略。
     */
    difference?: {
      /**
       * Chi-square statistic for additional restrictions.
       *
       * 新增约束的卡方统计量。
       */
      chi: number
      /**
       * Increase in degrees of freedom.
       *
       * 自由度增量。
       */
      df: number
      /**
       * Upper-tail probability.
       *
       * 右尾概率。
       */
      p: number
    }
  }[]
  /**
   * Pairwise contrasts under a proper scalar model, with uncertainty from the joint fit.
   *
   * 强等价模型得到恰当解时的两两比较，标准误来自联合拟合。
   */
  pairwiseMeans: (ReturnType<typeof inference> & {
    /**
     * Wave whose latent mean is compared.
     *
     * 待比较的波次。
     */
    wave: string
    /**
     * Wave subtracted from the first.
     *
     * 作为减数的波次。
     */
    against: string
    /**
     * Factor shared across waves.
     *
     * 各波次共同的因子。
     */
    factor: string
    /**
     * Scalar model used for the contrast.
     *
     * 比较所用的强等价模型类型。
     */
    level: 'scalar' | 'partialScalar'
    /**
     * Estimated factor standard deviation at the reference wave.
     *
     * 参照波次的因子标准差估计值。
     */
    referenceSD: number
    /**
     * Contrast divided by the reference standard deviation, with delta-method inference.
     *
     * 差值除以参照标准差，使用 Delta 法推断。
     */
    standardized: ReturnType<typeof inference>
  })[]
}

function record(value: unknown) {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function layout(options: LongitudinalOptions) {
  if (
    !record(options) ||
    !record(options.waves) ||
    Object.keys(options).some(
      (key) => !['estimator', 'waves', 'reference', 'invariance', 'release'].includes(key),
    )
  )
    throw new RangeError(tx('请检查纵向测量设置', 'Check the longitudinal model options.'))
  const { waves, estimator = 'MLR', invariance = 'strict', release = [] } = options
  const names = Object.keys(waves)
  const reference = options.reference === undefined ? names[0] : options.reference
  if (
    names.length < 2 ||
    !names.includes(reference) ||
    names.some((v) => !v.trim() || !record(waves[v]))
  )
    throw new RangeError(
      tx(
        '请提供至少两个波次，参照波次须在其中',
        'Supply two or more waves including the reference wave.',
      ),
    )
  if (
    !['ML', 'MLR', 'WLSMV'].includes(estimator) ||
    !invarianceLevels.includes(invariance) ||
    !Array.isArray(release)
  )
    throw new RangeError(
      tx(
        '请检查估计方法、等价层级和释放约束',
        'Check the estimator, invariance level and releases.',
      ),
    )
  const order = [reference, ...names.filter((v) => v !== reference)]
  const factors = Object.keys(waves[reference])
  if (!factors.length || factors.some((v) => !v.trim()))
    throw new RangeError(tx('请提供因子名称', 'Supply factor names.'))
  const columns = order.map((wave) => {
    const blocks = waves[wave]
    if (
      Object.keys(blocks).length !== factors.length ||
      factors.some((f) => {
        const items = blocks[f]
        return (
          !Object.hasOwn(blocks, f) ||
          !Array.isArray(items) ||
          items.length < 3 ||
          items.length !== waves[reference][f].length ||
          items.some((x) => typeof x !== 'string' || !x.trim())
        )
      })
    )
      throw new RangeError(
        tx(
          '各波次因子名称和题数须一致，每因子至少三题',
          'Match factor names and item counts across waves, with at least three items per factor.',
        ),
      )
    return factors.flatMap((f) => blocks[f])
  })
  const variables = columns.flat()
  uniqueVariables(variables)
  checkParameters(variables.length + factors.length * order.length)
  const blocks = factors.map((name) => ({ name, items: [...waves[reference][name]] }))
  const releases = release.map((entry) => {
    if (
      !record(entry) ||
      Object.keys(entry).some((k) => !['item', 'parameter', 'threshold'].includes(k))
    )
      throw new RangeError(tx('请检查释放约束的字段', 'Check the release fields.'))
    const g = columns.findIndex((row) => row.includes(entry.item))
    if (g <= 0)
      throw new RangeError(tx('请选择非参照波次的题目', 'Select an item at a nonreference wave.'))
    return { ...entry, group: order[g], item: columns[0][columns[g].indexOf(entry.item)] }
  })
  return {
    variables,
    reference,
    order,
    blocks,
    factors,
    estimator,
    releases,
    last: invarianceLevels.indexOf(invariance),
  }
}

export function longitudinalVariables(options: LongitudinalOptions) {
  return layout(options).variables
}

function prepare(rows: readonly Observation[], options: LongitudinalOptions) {
  const { variables, reference, order, blocks, factors, estimator, releases, last } =
    layout(options)
  const ordered = estimator === 'WLSMV'
  const {
    groups: [columns],
    levels,
  } = latentColumns(rows, variables, undefined, false, ordered ? variables.length : 0, true)
  const width = variables.length / order.length
  const groups = order.map((_, g) => columns.slice(g * width, (g + 1) * width))
  if (ordered)
    for (const [i, col] of groups[0].entries()) {
      const categories = new Set(col)
      if (
        groups.some(
          (group, g) =>
            levels[g * width + i] !== categories.size || !group[i].every((x) => categories.has(x)),
        )
      )
        throw new RangeError(
          tx(
            '同一题在各波次的类别须一致，请检查 {0}',
            'Match the categories of each item across waves. Check {0}.',
            variables[i],
          ),
        )
    }
  const counts = levels.slice(0, width)
  const release = cfaReleases(releases, order, blocks, counts, last)
  const steps = cfaSteps(counts, order.length, last, release)
  const input: CfaInput = {
    kind: 'cfa',
    estimator,
    release,
    groups,
    sizes: blocks.map((f) => f.items.length),
    steps,
    compare: false,
    fiml: false,
  }
  // Standardize each item across waves, then fit all columns jointly to one row per person.
  const common = standardize(input)
  const data: Data = {
    data: [common.data.flat()],
    n: columns[0].length,
    p: variables.length,
    ordinal: ordered ? variables.length : 0,
    center: order.flatMap(() => common.center.slice(0, width)),
    scale: order.flatMap(() => common.scale.slice(0, width)),
  }
  return { input, data, scale: common.scale, reference, order, factors, ordered }
}

// Reuse the cross-wave equality IDs, but place all factors and indicators in one covariance matrix.
function jointModel(input: CfaInput, sample: Moments, step: number) {
  const p = sample.mean.length,
    m = input.sizes.length,
    width = p / input.groups.length
  const samples = input.groups.map((_, g) => {
    const start = g * width
    return {
      n: sample.n,
      mean: sample.mean.slice(start, start + width),
      cov: subset(sample.cov, sequence(width, start)),
      cuts: sample.cuts.slice(start, start + width),
    }
  })
  const { groups, initial } = design(input, samples, step)
  const parameters = groups.flatMap((group, g) => {
    const node = (i: number) => (i < width ? g * width + i : p + g * m + i - width)
    return group.parameters.map((t) => ({
      ...t,
      i: node(t.i),
      j: t.kind === 'path' || t.kind === 'residual' ? node(t.j) : t.j,
    }))
  })
  function covariance(i: number, j: number) {
    parameters.push({ kind: 'residual', i, j, id: initial.length, value: 0 })
    initial.push(0)
  }
  for (let a = 0; a < groups.length; a++)
    for (let b = 0; b < a; b++) {
      for (let i = 0; i < width; i++) covariance(a * width + i, b * width + i)
      for (let i = 0; i < m; i++)
        for (let j = 0; j < m; j++) covariance(p + a * m + i, p + b * m + j)
    }
  checkParameters(initial.length)
  const loadings = parameters.filter((t) => t.kind === 'path')
  const group: Design = {
    p,
    dimension: p + groups.length * m,
    parameters,
    loadings,
    orderedPaths: loadings,
    paths: [],
    covariances: parameters.filter((t) => t.kind === 'residual' && t.i !== t.j),
    means: parameters.filter((t) => t.kind === 'mean' && t.i >= p),
    cuts: sample.cuts,
    delta: 0,
  }
  const model: Model = { groups: [group], initial, k: initial.length, meanStructure: true }
  return { model, groups }
}

type Fit = ReturnType<typeof fitNormal> | ReturnType<typeof fitOrdinal>
function* prepareFit(data: Data, estimator: Estimator) {
  if (estimator === 'WLSMV') {
    const context = yield* ordinalContext(data)
    return { sample: context.samples[0], fit: (model: Model): Fit => fitOrdinal(model, context) }
  }
  const context = normalContext(data, estimator === 'MLR')
  return {
    sample: context.samples[0],
    fit: (model: Model): Fit => fitNormal(model, context, 0, undefined, true),
  }
}

function comparison(first: Fit, next: Fit) {
  if (
    !first.proper ||
    !next.proper ||
    !Number.isFinite(first.test.chi) ||
    !Number.isFinite(next.test.chi) ||
    first.test.raw - next.test.raw > 1e-10 * Math.max(1, first.test.raw)
  )
    return
  try {
    const [chi, df, p] =
      'deltas' in first && 'deltas' in next
        ? ordinalDifference(first, next)
        : likelihoodDifference(first.test, next.test)
    if (df > 0 && chi >= 0 && Number.isFinite(chi) && Number.isFinite(p)) return { chi, df, p }
  } catch (error) {
    // The ordinal difference projection may be singular even when both fits are proper.
    if (!(error instanceof Error) || error.constructor !== Error) throw error
  }
}

export function* longitudinalPlan(
  rows: readonly Observation[],
  options: LongitudinalOptions,
): Plan<LongitudinalFit> {
  const { input, data, scale, reference, order, factors, ordered } = prepare(rows, options)
  const { sample, fit } = yield* prepareFit(data, input.estimator)
  const result: LongitudinalFit = {
    n: data.n,
    estimator: input.estimator,
    reference,
    waves: order,
    steps: [],
    pairwiseMeans: [],
  }
  const levels: LongitudinalFit['steps'][number]['level'][] = ordered
    ? ['configural', 'thresholds', 'metric', 'scalar', 'strict']
    : [...invarianceLevels]
  let previous: Fit | undefined
  for (const step of [0, ...input.steps]) {
    const { model, groups } = jointModel(input, sample, step)
    const next = fit(model)
    if (next.fits[0].cuts.some((row) => row.some((t, i) => i > 0 && t <= row[i - 1])))
      throw new RangeError(
        tx(
          '拟合阈值须严格递增，请检查跨波约束',
          'Fitted thresholds must increase strictly. Check cross-wave constraints.',
        ),
      )
    const [chi, df, p, cfi, tli, rmsea, rmseaLower, rmseaUpper, srmr, aic, bic] = next.stats
    const level = levels[step]
    result.steps.push({
      level,
      proper: next.proper,
      fit: { chi, df, p, cfi, tli, rmsea, rmseaLower, rmseaUpper, srmr, aic, bic },
      difference: previous && comparison(previous, next),
    })
    if (level === 'scalar' && next.proper) {
      const partial = input.release?.some((r) => r.parameter !== 'residual')
      result.pairwiseMeans = meanPairs(next, groups, scale).map(([g, h, f, ...values]) => ({
        wave: order[g - 1],
        against: order[h - 1],
        factor: factors[f - 1],
        level: partial ? 'partialScalar' : 'scalar',
        ...inference(values),
        referenceSD: values[6],
        standardized: inference(values.slice(7)),
      }))
    }
    previous = next
  }
  return result
}

/**
 * Test measurement invariance across waves in a joint CFA. Factors covary freely and
 * matching items have correlated residuals across waves.
 *
 * 用联合 CFA 检验重复测量的跨波次等价性。各因子自由相关，同题残差允许跨波次相关。
 *
 * @typeParam T - Wide record type with distinct column names for each wave’s items.
 *
 * 各波次题目列名互不重复的宽表记录类型。
 *
 * @param rows - One record per participant. Only participants observed on every item at every wave are included.
 *
 * 每名被试一条记录。仅纳入各波次所有题目均有观测值的被试。
 *
 * @param options - Define at least two waves using the same factor names and matching items by position.
 *
 * 至少指定两个波次。各波次使用相同因子名，按位置匹配题目。
 *
 * @returns Successive fits and difference tests in `steps`. A proper scalar fit also yields latent mean contrasts in `pairwiseMeans`.
 *
 * `steps` 给出逐级拟合和差异检验。强等价模型的解恰当时，`pairwiseMeans` 还给出潜均值的两两比较。
 */
export function longitudinalInvariance<T extends { [K in keyof T]: Observation[string] }>(
  rows: readonly T[],
  options: LongitudinalOptions,
): LongitudinalFit {
  return runSync(longitudinalPlan(rows, options))
}
