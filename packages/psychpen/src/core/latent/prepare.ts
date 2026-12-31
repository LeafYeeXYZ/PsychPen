import { tx } from '../../locale.ts'
import { uniqueVariables, type Observation } from '../groups.ts'
import { latentColumns } from './columns.ts'
import type { CfaInput, SemInput, Estimator } from './data.ts'
import { cfaReleases, cfaSteps, type CfaRelease } from './partial.ts'
import { pathOptions } from './pathOptions.ts'
import { structuralModel, type StructuralOptions } from './structural.ts'

/**
 * Measurement invariance levels in order of increasing constraints.
 *
 * 按约束从少到多排列的测量等价性检验层级。
 */
export const invarianceLevels = ['configural', 'metric', 'scalar', 'strict'] as const

/**
 * Measurement model and data selection rules for `prepareCfa`.
 *
 * `prepareCfa` 所用的测量模型和数据筛选规则。
 */
export type CfaPreparationOptions = {
  /**
   * Factor definitions in model order. Assign each item to only one factor.
   *
   * 按模型顺序列出各因子。每道题只能归属一个因子。
   */
  factors: {
    /**
     * Unique factor name.
     *
     * 不重复的因子名称。
     */
    name: string
    /**
     * Item column names. Supply at least three for a single factor or two per factor otherwise.
     *
     * 题目列名。单因子模型至少三题，多因子模型每个因子至少两题。
     */
    items: string[]
  }[]
  /**
   * Use ML or MLR for continuous indicators and WLSMV for ordinal indicators.
   *
   * 连续指标用 ML 或 MLR，有序指标用 WLSMV。
   */
  estimator: Estimator
  /**
   * Drop incomplete rows or use full information maximum likelihood with ML or MLR.
   *
   * 删除不完整的记录，或在 ML、MLR 下使用全信息极大似然法。
   */
  missing: 'listwise' | 'fiml'
  /**
   * Also fit a one-factor model for comparison. Defaults to false.
   *
   * 另拟合单因子模型以作比较，默认关闭。
   */
  compare?: boolean
  /**
   * Estimate item intercepts. Defaults to false for single-group ML/MLR with listwise deletion.
   * Multigroup ML/MLR and FIML always include a mean structure. Omit this option for WLSMV.
   *
   * 估计题目截距。单组 ML/MLR 采用整行删除时默认关闭。
   * 多组 ML/MLR 及 FIML 必须包含均值结构。使用 WLSMV 时省略此项。
   */
  meanStructure?: boolean
  /**
   * Grouping column for invariance tests. Omit to fit a single group.
   *
   * 等价性检验的分组列名。省略时拟合单组模型。
   */
  group?: string
  /**
   * Highest invariance level to test across groups. Defaults to strict.
   *
   * 组间测量等价性检验的最高层级，默认为严格等价。
   */
  invariance?: (typeof invarianceLevels)[number]
  /**
   * Group label placed first for identification and mean comparisons. Defaults to the first sorted group.
   *
   * 用于定标和潜均值比较的参照组标签。默认取排序后的第一组。
   */
  referenceGroup?: string
  /**
   * Free item parameters in nonreference groups. Retain at least two anchors per factor and group.
   *
   * 在非参照组释放题目参数。每组每个因子至少保留两道锚题。
   */
  release?: readonly CfaRelease[]
}

/**
 * Prepare a confirmatory factor model for `latentModel`.
 *
 * 为 `latentModel` 准备验证性因素模型。
 *
 * @param rows - One record per participant, with numeric items and an optional group label.
 *
 * 每名被试一条记录，含数值题目得分和可选的组别标签。
 *
 * @param options - Ordered factor definitions, estimator, missing-data rule and optional group constraints.
 *
 * 按模型顺序排列的因子定义、估计方法、缺失值处理方式和可选的组间约束。
 *
 * @returns Pass `input` to `latentModel`. Use `labels`, `items` and `groupLabels` to identify
 * factors, items and groups in the results.
 *
 * 将 `input` 传给 `latentModel`，用 `labels`、`items` 和 `groupLabels` 对照结果中的因子、题目和组别。
 */
export function prepareCfa(
  rows: readonly Observation[],
  {
    factors,
    estimator,
    missing,
    compare = false,
    meanStructure,
    group,
    invariance = 'strict',
    referenceGroup,
    release,
  }: CfaPreparationOptions,
) {
  const ordinal = estimator === 'WLSMV'
  if (ordinal && missing === 'fiml')
    throw new Error(
      tx('WLSMV 仅支持整行删除，请更改缺失处理方式', 'Use listwise deletion with WLSMV.'),
    )
  const minimum = factors.length === 1 ? 3 : 2
  if (
    !factors.length ||
    factors.some((f) => !f?.name?.trim() || !f.items || f.items.length < minimum)
  )
    throw new Error(
      tx(
        '请填写因子名称，并为每个因子分配至少 {0} 道题',
        'Name each factor and assign at least {0} items to it.',
        minimum,
      ),
    )
  const labels = factors.map((f) => f.name.trim())
  if (new Set(labels).size !== labels.length)
    throw new Error(tx('因子名称有重复', 'Give each factor a unique name.'))
  const items = factors.flatMap((f) => f.items)
  uniqueVariables(group ? [...items, group] : items)
  const {
    groups,
    labels: groupLabels,
    levels,
  } = latentColumns(rows, items, group, missing === 'fiml', ordinal ? items.length : 0, true)
  if (referenceGroup !== undefined) {
    const index = groupLabels.indexOf(referenceGroup)
    if (!group || index < 0)
      throw new RangeError(tx('请选择有效的参照组', 'Choose an existing reference group.'))
    if (index > 0) {
      groupLabels.unshift(...groupLabels.splice(index, 1))
      groups.unshift(...groups.splice(index, 1))
    }
  }
  const orderedGroups = Boolean(ordinal && group)
  const binary = orderedGroups && levels.includes(2)
  const last = group ? invarianceLevels.indexOf(invariance) : 0
  if (last < 0) throw new RangeError(tx('请选择等价性检验层级', 'Choose a valid invariance level.'))
  const released = cfaReleases(release, groupLabels, factors, levels, last)
  const steps = cfaSteps(levels, groups.length, last, released)
  const input: CfaInput = {
    kind: 'cfa',
    groups,
    estimator,
    fiml: missing === 'fiml',
    compare,
    meanStructure,
    sizes: factors.map((f) => f.items.length),
    steps,
    ...(released && { release: released }),
  }
  return { input, labels, items, ordinal, groupLabels, levels, orderedGroups, binary, last }
}

/**
 * Prepare a structural model for `latentModel`.
 *
 * 为 `latentModel` 准备结构方程模型。
 *
 * @param rows - One record per participant with observed variables and any grouping column.
 *
 * 每名被试一条记录，含模型的观测变量及指定的分组列。
 *
 * @param options - Equations, optional measurement model, estimator and data handling. Bootstrap resampling requires ML.
 *
 * 方程、可选的测量模型、估计方法和数据处理设置。Bootstrap 重抽样须使用 ML。
 *
 * @returns Pass `input` to `latentModel`. Use `names`, `edges`, `effects` and `groupLabels` to interpret result indices.
 *
 * 将 `input` 传给 `latentModel`，用 `names`、`edges`、`effects` 和 `groupLabels` 对照结果中的变量、路径、效应和组别索引。
 */
export function prepareSem(rows: readonly Observation[], options: StructuralOptions) {
  const { estimator, missing, group, B = 0, seed = 2026 } = options
  const { observed, names, edges, effects, params } = structuralModel(options)
  const ordinal = estimator === 'WLSMV',
    latent = names.length > observed.length
  const nOutcomes = params.nOrderedOutcomes ?? 0
  if (!ordinal && nOutcomes)
    throw new Error(tx('有序因变量请使用 WLSMV', 'Use WLSMV for ordered outcomes.'))
  if (ordinal && ((!latent && !nOutcomes) || missing !== 'listwise'))
    throw new Error(
      tx(
        'WLSMV 需要有序测量指标或有序因变量，仅支持整行删除',
        'WLSMV requires ordinal indicators or ordered outcomes and listwise deletion.',
      ),
    )
  if (!Number.isInteger(B) || B < 0 || B > 10000 || (B > 0 && B < 100))
    throw new Error(
      tx(
        'Bootstrap 次数请填 0 或 100 至 10000 的整数',
        'Use 0 or a whole number from 100 to 10,000 for bootstrap samples.',
      ),
    )
  if (B && estimator !== 'ML')
    throw new Error(
      tx(
        '重抽样请使用 ML 估计，其他估计方法请将次数设为 0',
        'Choose ML for bootstrapping or set the sample count to 0.',
      ),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const nItems = params.sizes.reduce((a, b) => a + b, 0)
  const { groups, labels: groupLabels } = latentColumns(
    rows,
    observed,
    group,
    missing === 'fiml',
    ordinal ? nItems + nOutcomes : 0,
    false,
  )
  if ((names.length ** 2 + effects.length) * groups.length * B > 30_000_000)
    throw new Error(
      tx(
        '重抽样模型过大，请减少抽样次数、变量或组别',
        'Reduce the number of bootstrap samples, variables or groups.',
      ),
    )
  const input: SemInput = {
    kind: 'sem',
    groups,
    estimator,
    fiml: missing === 'fiml',
    ...params,
    ...pathOptions(options, edges, effects, groupLabels),
    B,
    seed,
  }
  return { input, names, edges, effects, ordinal, latent, groupLabels }
}
