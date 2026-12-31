import { tx } from '../../locale.ts'
import type { Factors } from '../../sem.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { latentColumns } from './columns.ts'
import { checkParameters, standardize, type Moments } from './data.ts'
import { measurementModel } from './measurement.ts'
import { likelihoodDifference } from './measures.ts'
import { blocks, numbering, starting, type Design, type Parameter } from './model.ts'
import { fitNormal, normalContext, type ModelFit } from './normal.ts'
import { cfaReleases, meanPairs, pairwiseMeans } from './partial.ts'
import { invarianceLevels } from './prepare.ts'

/**
 * A second-order factor measured by at least three first-order factors in independent groups.
 *
 * 在独立组间比较由至少三个一阶因子测量的二阶因子。
 */
export interface SecondOrderOptions {
  /**
   * At least two distinct continuous indicators per first-order factor. Do not reuse items.
   *
   * 每个一阶因子至少指定两个连续指标，题目不能重复使用。
   */
  factors: Factors
  /**
   * Second-order factor name. Defaults to G.
   *
   * 二阶因子名称，默认为 G。
   */
  general?: string
  /**
   * Column identifying independent groups.
   *
   * 区分独立组的分组列。
   */
  group: string
  /**
   * Group label for the zero latent mean and reference SD. Defaults to the first sorted label.
   *
   * 潜均值固定为零且提供标准化基准的组别标签，默认为排序后的首组。
   */
  referenceGroup?: string
  /**
   * ML or robust MLR (default) on complete records.
   *
   * 用完整记录进行 ML 或稳健 MLR（默认）估计。
   */
  estimator?: 'ML' | 'MLR'
  /**
   * Highest level to test. Metric, scalar and strict (default) each have two steps.
   *
   * 最高检验层级。弱、强和严格等价（默认）分别分两步检验。
   */
  invariance?: (typeof invarianceLevels)[number]
  /**
   * Free selected constraints. Keep at least two anchors per factor in each group,
   * sharing loadings and, from scalar invariance, intercepts.
   *
   * 释放指定约束。每组每个因子至少保留两个载荷相等的锚指标，
   * 强等价及以上还须保持这些指标的截距相等。
   */
  release?: readonly {
    /**
     * Nonreference group label.
     *
     * 非参照组标签。
     */
    group: string
    /**
     * Item column or first-order factor name.
     *
     * 题目列名或一阶因子名称。
     */
    item: string
    /**
     * Loading, intercept or residual variance.
     *
     * 载荷、截距或残差方差。
     */
    parameter: 'loading' | 'intercept' | 'residual'
  }[]
}

const steps = [
  'configural',
  'firstMetric',
  'secondMetric',
  'firstScalar',
  'secondScalar',
  'firstStrict',
  'secondStrict',
] as const

function settings(options: SecondOrderOptions) {
  const {
    factors,
    group,
    general = 'G',
    estimator = 'MLR',
    invariance = 'strict',
    referenceGroup,
    release = [],
    ...rest
  } = options
  const last = invarianceLevels.indexOf(invariance)
  if (
    Object.keys(rest).length ||
    !['ML', 'MLR'].includes(estimator) ||
    last < 0 ||
    typeof group !== 'string' ||
    !group.trim() ||
    (referenceGroup !== undefined &&
      (typeof referenceGroup !== 'string' || !referenceGroup.trim())) ||
    !Array.isArray(release)
  )
    throw new RangeError(
      tx(
        '请核对二阶等价性设置，仅支持 ML 或 MLR',
        'Check second-order invariance settings. Use ML or MLR.',
      ),
    )
  measurementModel({ kind: 'secondOrder', general, estimator, factors })
  const traits = Object.keys(factors)
  uniqueVariables([...Object.values(factors).flat(), ...traits, general, group])
  // Choose common markers before indexing to keep the same scale in all nested models.
  function anchored(name: string, block: readonly string[]) {
    const marker = block.find(
      (item) => !release.some((t) => t?.item === item && t.parameter === 'loading'),
    )
    if (marker === undefined)
      throw new RangeError(
        tx(
          '因子 {0} 至少需要一个各组共享的标记指标',
          'Keep one common marker for {0} across all groups.',
          name,
        ),
      )
    return { name, items: [marker, ...block.filter((v) => v !== marker)] }
  }
  const higher = anchored(general, traits)
  const lower = higher.items.map((name) => anchored(name, factors[name]))
  const variables = lower.flatMap((f) => f.items)
  return { variables, lower, higher, estimator, group, referenceGroup, release, last }
}

export function secondOrderVariables(options: SecondOrderOptions) {
  return settings(options).variables
}

function model(
  samples: Moments[],
  sizes: number[],
  release: ReturnType<typeof cfaReleases>,
  step: number,
) {
  const p = samples[0].mean.length,
    general = p + sizes.length
  const items = blocks(sizes)
  const parents = Array.from({ length: general }, (): number[] => [])
  for (const [f, block] of items.entries()) for (const i of block) parents[i].push(p + f)
  const { initial, free } = numbering()
  const groups = samples.map((sample, g): Design => {
    const { load, psi, proxy } = starting(sample, items, parents, false)
    const parameters: Parameter[] = []
    const released = (i: number, parameter: string) =>
      release?.some((t) => t.group === g && t.item === i && t.parameter === parameter)
    function term(
      kind: Parameter['kind'],
      i: number,
      j: number,
      value: number,
      equal = false,
      fixed = false,
    ) {
      const id = fixed ? -1 : free(value, equal ? kind + i : undefined)
      const t = { kind, i, j, value, id }
      parameters.push(t)
      return t
    }
    const loadings: Parameter[] = [],
      paths: Parameter[] = [],
      means: Parameter[] = []
    for (const [f, block] of items.entries()) {
      const a = p + f
      for (const i of block) {
        loadings.push(
          term('path', i, a, load[i], step >= 1 && !released(i, 'loading'), i === block[0]),
        )
        term('mean', i, 0, sample.mean[i], step >= 3 && !released(i, 'intercept'))
        term('residual', i, i, psi[i], step >= 5 && !released(i, 'residual'))
      }
      const b = Math.sqrt(psi[a] / psi[p]) * (proxy[a][p] < 0 ? -1 : 1)
      paths.push(term('path', a, general, b, step >= 2 && !released(a, 'loading'), f === 0))
      term('residual', a, a, psi[a] / 2, step >= 6 && !released(a, 'residual'))
      // Decompose free first-order means into a common shift and released intercepts.
      if (g && (step === 3 || (step >= 4 && released(a, 'intercept')))) term('mean', a, 0, 0)
    }
    term('residual', general, general, psi[p] / 2)
    if (g && step >= 4) means.push(term('mean', general, 0, 0))
    return {
      p,
      dimension: general + 1,
      parameters,
      loadings,
      paths,
      means,
      orderedPaths: [...paths, ...loadings],
      covariances: [],
      cuts: [],
      delta: 0,
    }
  })
  checkParameters(initial.length)
  return { groups, initial, k: initial.length, meanStructure: true }
}

function stage(level: (typeof steps)[number], current: ModelFit, previous?: ModelFit) {
  const [chiSquare, df, p, cfi, tli, rmsea, low, high, srmr, aic, bic] = current.stats
  const [delta, change, probability] = previous
    ? likelihoodDifference(previous.test, current.test)
    : []
  return {
    /**
     * First steps constrain items and second steps constrain first-order factors.
     *
     * 各层级的第一步约束题目，第二步约束一阶因子。
     */
    level,
    /**
     * Fit statistics, with 90% RMSEA limits.
     *
     * 拟合指标，含 RMSEA 的 90% 置信限。
     */
    fit: {
      /**
       * Model chi-square statistic.
       *
       * 模型卡方统计量。
       */
      chiSquare,
      /**
       * Model degrees of freedom.
       *
       * 模型自由度。
       */
      df,
      /**
       * Upper-tail probability.
       *
       * 右尾概率。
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
       * 90% confidence limits for RMSEA.
       *
       * RMSEA 的 90% 置信区间上下限。
       */
      rmseaCI: [low, high] as [number, number],
      /**
       * Standardized root mean square residual.
       *
       * 标准化残差均方根。
       */
      srmr,
      /**
       * Akaike information criterion.
       *
       * 赤池信息准则。
       */
      aic,
      /**
       * Bayesian information criterion.
       *
       * 贝叶斯信息准则。
       */
      bic,
    },
    /**
     * Difference from the preceding model, scaled for MLR. A nonpositive correction gives NaN.
     *
     * 与前一个模型的差异，MLR 下采用校正检验。校正系数非正时返回 NaN。
     */
    difference: previous
      ? {
          /**
           * Chi-square difference statistic.
           *
           * 卡方差异统计量。
           */
          chiSquare: delta,
          /**
           * Additional degrees of freedom.
           *
           * 增加的自由度。
           */
          df: change,
          /**
           * Upper-tail probability.
           *
           * 右尾概率。
           */
          p: probability,
        }
      : undefined,
  }
}

/**
 * Test second-order measurement invariance on complete continuous observations.
 * The first indicator with no loading release across groups sets each factor's scale.
 *
 * 用连续变量的完整记录检验二阶测量等价性。
 * 每个因子以各组均未释放载荷的第一个指标定标。
 */
export function secondOrderInvariance(rows: readonly Observation[], options: SecondOrderOptions) {
  const { variables, lower, higher, estimator, group, referenceGroup, release, last } =
    settings(options)
  const { labels, groups } = latentColumns(rows, variables, group, false, 0, true)
  if (referenceGroup !== undefined) {
    const ref = labels.indexOf(referenceGroup)
    if (ref < 0)
      throw new RangeError(tx('未找到指定的参照组', 'The reference group was not found.'))
    labels.unshift(...labels.splice(ref, 1))
    groups.unshift(...groups.splice(ref, 1))
  }
  const factors = [...lower, higher]
  const releases = cfaReleases(release, labels, factors, [], last)
  const sizes = lower.map((f) => f.items.length)
  const data = standardize({
    kind: 'cfa',
    groups,
    sizes,
    estimator,
    fiml: false,
    steps: [],
    compare: false,
  })
  data.scale.push(data.scale[data.p])
  const context = normalContext(data, estimator === 'MLR')
  let previous: ModelFit | undefined
  let pairs: number[][] = []
  const invariance = steps.slice(0, last * 2 + 1).map((level, step) => {
    const design = model(context.samples, sizes, releases, step)
    const current = fitNormal(design, context)
    if (!current.proper)
      throw new Error(
        tx(
          '二阶模型 {0} 出现不恰当解，请检查方差和模型设定',
          'Improper second-order solution at {0}. Check variances and model specification.',
          level,
        ),
      )
    if (level === 'secondScalar') {
      const contrasts = design.groups.map(({ dimension, parameters, means }) => ({
        p: dimension - 1,
        parameters,
        means,
      }))
      pairs = meanPairs(current, contrasts, data.scale)
    }
    const result = stage(level, current, previous)
    previous = current
    return result
  })
  return {
    /**
     * Number of complete observations with group labels.
     *
     * 有组别标签的完整记录数。
     */
    n: data.n,
    /**
     * Group labels and sample sizes, reference group first.
     *
     * 组别标签及样本量，参照组排在首位。
     */
    groups: labels.map((name, g) => ({
      /**
       * Group label.
       *
       * 组别标签。
       */
      name,
      /**
       * Complete records in this group.
       *
       * 该组的完整记录数。
       */
      n: context.samples[g].n,
    })),
    /**
     * Second-order factor name.
     *
     * 二阶因子名称。
     */
    general: higher.name,
    /**
     * Reference group label.
     *
     * 参照组标签。
     */
    referenceGroup: labels[0],
    /**
     * Estimator used throughout the sequence.
     *
     * 各层检验使用的估计方法。
     */
    estimator,
    /**
     * Marker loadings fixed to one at both orders.
     *
     * 一阶和二阶因子上载荷固定为 1 的标记指标。
     */
    markers: factors.map(({ name, items }) => ({
      /**
       * Factor being scaled.
       *
       * 需定标的因子。
       */
      factor: name,
      /**
       * Marker item or first-order factor.
       *
       * 标记题或标记一阶因子。
       */
      item: items[0],
    })),
    /**
     * Successive nested fits starting with configural invariance.
     *
     * 从形态等价开始的各嵌套模型拟合结果。
     */
    invariance,
    /**
     * Second-order latent mean differences under full or partial scalar invariance.
     *
     * 完全或部分强等价下的二阶因子潜均值差。
     */
    pairwiseMeans: pairwiseMeans(
      pairs,
      labels,
      [higher.name],
      release.some((t) => t.parameter !== 'residual'),
    ),
  }
}

/**
 * Second-order invariance tests and latent mean contrasts.
 *
 * 二阶测量等价性检验与潜均值比较。
 * @useDeclaredType
 */
export type SecondOrderFit = ReturnType<typeof secondOrderInvariance>
