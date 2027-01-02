/**
 * Estimate direct and indirect effects for single, parallel, serial and moderated mediation models.
 *
 * 估计简单中介、平行中介、链式中介和有调节的中介模型中的直接效应与间接效应。
 *
 * @module mediation
 */

export { SimpleMediationModel } from './core/mediation/index.ts'
export { conditional, type ConditionalJob } from './core/mediation/conditional.ts'
export { multiple, type MultipleJob } from './core/mediation/multiple.ts'
export { mediationPaths } from './core/mediation/paths.ts'

import { mean, std } from './core/base.ts'
import { sortedLevels } from './core/groups.ts'
import { conditional } from './core/mediation/conditional.ts'
import { multiple } from './core/mediation/multiple.ts'
import { mediationPaths } from './core/mediation/paths.ts'
import { SimpleMediationModel } from './core/mediation/simple.ts'
import { generator } from './distributions.ts'
import { tx } from './locale.ts'
import {
  checkAlpha,
  checkBootstrap,
  columns,
  groupCodes,
  type Group,
  vector,
} from './validation.ts'

/**
 * Covariates and resampling settings shared by multiple and moderated mediation.
 *
 * 多重中介与有调节的中介模型共用的协变量和重抽样设置。
 */
interface BootstrapOptions {
  /**
   * Bootstrap samples per group, from 100 to 100,000. Defaults to 1,000.
   *
   * 每组的重抽样次数，取 100 至 100,000，默认为 1,000。
   */
  bootstrap?: number
  /**
   * Integer random seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 随机种子，取 0 至 2,147,483,647 之间的整数，默认为 2026。
   */
  seed?: number
  /**
   * Covariates included in every regression, one column per covariate.
   *
   * 各回归方程均纳入的协变量，每个协变量一列。
   */
  controls?: number[][]
  /**
   * Track bootstrap progress.
   *
   * 跟踪重抽样进度。
   *
   * @param done - Valid draws across groups for multiple mediation, or attempts for moderated mediation.
   *
   * 多重中介中为各组累计的有效抽样次数，有调节的中介中为已尝试次数。
   * @param total - Requested draws across all groups.
   *
   * 所有组计划的重抽样总次数。
   */
  onProgress?: (done: number, total: number) => void
}

function estimateCI([estimate, se, low, high]: number[]) {
  const ci: [number, number] = [low, high]
  return { estimate, se, ci }
}
function interval(row: number[]) {
  return { ...estimateCI(row), standardized: row[4] }
}

/**
 * Estimate direct, indirect and total effects with one mediator and at least four complete observations.
 *
 * 用至少四条完整观测估计单一中介模型的直接效应、间接效应和总效应。
 *
 * @param x - Predictor values, one per observation.
 *
 * 自变量，每条观测一个值。
 * @param m - Mediator values in the same order as `x`.
 *
 * 中介变量，行序与 `x` 一致。
 * @param y - Outcome values aligned with `x` and `m`.
 *
 * 因变量，与 `x` 和 `m` 逐行对齐。
 * @param options - Resample count, random seed and significance level. Resampling is off by default.
 *
 * 重抽样次数、随机种子和显著性水平，默认不重抽样。
 * @returns Path coefficients and effects. With resampling, `intervals.ab` gives the percentile interval for the indirect effect.
 *
 * 返回路径系数和各项效应。启用重抽样时，`intervals.ab` 给出间接效应的百分位置信区间。
 */
export function mediation(
  x: number[],
  m: number[],
  y: number[],
  {
    bootstrap = 0,
    seed = 2026,
    alpha = 0.05,
  }: {
    /**
     * Use 100 to 100,000 resamples or 0 to skip resampling (default).
     *
     * 重抽样次数为 100 至 100,000，默认为 0，表示不重抽样。
     */
    bootstrap?: number
    /**
     * Integer seed from 0 to 2,147,483,647. Defaults to 2026.
     *
     * 随机种子为 0 至 2,147,483,647 之间的整数，默认为 2026。
     */
    seed?: number
    /**
     * Significance level for the two-sided interval. Defaults to 0.05.
     *
     * 双侧置信区间的显著性水平，默认为 0.05。
     */
    alpha?: number
  } = {},
) {
  columns([x, m, y], 3, 4)
  checkAlpha(alpha)
  if (bootstrap !== 0) checkBootstrap(bootstrap, seed)
  const model = new SimpleMediationModel(x, m, y)
  return {
    a: model.a,
    b: model.b,
    total: model.c,
    direct: model.cPrime,
    indirect: model.ab,
    intervals: bootstrap ? model.bootstrap(bootstrap, alpha, generator(seed)) : undefined,
  }
}

/**
 * Path structure and group comparisons for multiple mediation.
 *
 * 多重中介模型的路径结构与组间比较。
 */
export interface MultipleMediationOptions extends BootstrapOptions {
  /**
   * Link up to eight mediators in input order. By default, mediators act in parallel.
   *
   * 按输入顺序串联最多八个中介变量。默认拟合平行中介模型。
   */
  serial?: boolean
  /**
   * One label per observation for 2–20 groups. Groups are resampled in numeric or natural
   * label order. Contrasts subtract the later group from the earlier one.
   *
   * 每条观测提供一个组别标签，共 2 至 20 组。按数值或标签的自然顺序逐组重抽样，组间差值为前组减后组。
   */
  group?: Group[]
}

/**
 * Estimate indirect effects through parallel or serial mediators.
 *
 * 估计平行或链式中介模型中各条路径的间接效应。
 *
 * @param x - Predictor values, one per observation.
 *
 * 自变量，每条观测一个值。
 * @param mediators - One column per mediator, aligned with `x`. Serial models link up to eight in input order.
 *
 * 每个中介变量一列，行序与 `x` 一致。链式模型按传入顺序串联，最多八列。
 * @param y - Outcome values in the same observation order.
 *
 * 因变量，观测顺序与其他各列一致。
 * @param options - Set `serial: true` to replace the default parallel paths. Use `group` for group comparisons.
 *
 * 默认拟合平行中介模型。设 `serial: true` 可拟合链式模型，传入 `group` 可做组间比较。
 * @returns Group estimates and pairwise `differences`. Path indices run from 0 (X) through 1 to k (mediators) to k + 1 (Y).
 *
 * 返回各组估计和组间两两差值 `differences`。路径中 X 的索引为 0，中介变量为 1 至 k，Y 为 k + 1。
 */
export function multipleMediation(
  x: number[],
  mediators: number[][],
  y: number[],
  options: MultipleMediationOptions = {},
) {
  const {
    serial = false,
    group,
    controls = [],
    bootstrap: B = 1000,
    seed = 2026,
    onProgress,
  } = options
  checkBootstrap(B, seed)
  const nM = mediators.length
  if (!nM || (serial && nM > 8))
    throw new RangeError(
      tx('请检查中介变量个数', 'Supply at least one mediator, up to eight for serial paths'),
    )
  const data = [x, ...mediators, y, ...controls]
  const n = columns(data, 3, data.length + 1)
  const { levels, codes } = group
    ? groupCodes(group, n, sortedLevels(group))
    : { levels: [0], codes: x.map(() => 0) }
  const { edges, routes, pathIndex } = mediationPaths(nM, controls.length, serial)
  if (levels.length > 20 || (edges.length + routes.length + 3) * B * levels.length > 15000000)
    throw new RangeError(
      tx('请减少分组数、路径或抽样次数', 'Reduce groups, paths or bootstrap samples'),
    )
  const byGroup = levels.map(() => Array<number>())
  codes.forEach((code, i) => byGroup[code].push(i))
  if (byGroup.some((rows) => rows.length <= data.length))
    throw new RangeError(tx('组内有效样本过少', 'Too few observations per group'))
  const groups = byGroup.map((rows) => data.map((col) => Float64Array.from(rows, (i) => col[i])))
  const result = multiple({ groups, edges, pathIndex, nM, serial, B, seed }, onProgress)
  const estimates = result.estimates.map((values, i) => ({
    group: levels[i],
    attempts: result.attempts[i],
    paths: edges.map(([from, to], j) => ({ from, to, ...interval(values[j]) })),
    indirect: routes.map((route, j) => ({ route, ...interval(values[edges.length + j]) })),
    totalIndirect: interval(values[values.length - 3]),
    direct: interval(values[values.length - 2]),
    total: interval(values[values.length - 1]),
  }))
  const differences = result.differences.flatMap((pairs, j) =>
    pairs.map((values, i) => ({
      first: levels[i],
      second: levels[j],
      indirect: routes.map((route, k) => ({ route, ...estimateCI(values[k]) })),
      totalIndirect: estimateCI(values[values.length - 3]),
      direct: estimateCI(values[values.length - 2]),
      total: estimateCI(values[values.length - 1]),
    })),
  )
  return { estimates, differences }
}

/**
 * Moderated path and moderator values for estimating conditional indirect effects.
 *
 * 估计条件间接效应时受调节的路径和调节变量取值。
 */
export interface ModeratedMediationOptions extends BootstrapOptions {
  /**
   * Path moderated by W. The default is X → M (`first`). Choose `second` for M → Y.
   *
   * W 调节的路径。默认为 X → M（`first`），选 `second` 可改为 M → Y。
   */
  stage?: 'first' | 'second'
  /**
   * Up to ten values on the original scale of continuous W. Defaults to the mean and one SD below and above it.
   *
   * 连续调节变量 W 在原始量尺上的取值，最多十个。默认取均值及均值上下各一个标准差处的值。
   */
  points?: number[]
  /**
   * Treat W as binary, coding this level as 0 and the other as 1. Both levels replace `points`.
   *
   * 将 W 视为二分类变量，此水平编码为 0，另一水平编码为 1。直接使用这两个水平，忽略 `points`。
   */
  reference?: number
}

/**
 * Estimate how the indirect effect changes with the moderator W.
 *
 * 估计间接效应如何随调节变量 W 变化。
 *
 * @param x - Predictor values, one per observation.
 *
 * 自变量，每条观测一个值。
 * @param m - Mediator values aligned with `x`.
 *
 * 中介变量，行序与 `x` 一致。
 * @param y - Outcome values aligned with `x` and `m`.
 *
 * 因变量，与 `x` 和 `m` 逐行对齐。
 * @param w - Nonconstant moderator in the same row order. Set `reference` for a binary moderator.
 *
 * 按相同行序传入的调节变量，须有变异。二分类时用 `reference` 指定参照组。
 * @param options - W moderates X → M by default. Set `stage: 'second'` for M → Y.
 *
 * 默认由 W 调节 X → M 路径，设 `stage: 'second'` 可改为调节 M → Y 路径。
 * @returns `conditional` gives effects at each probe value. `index` is the change in the indirect effect per unit increase in W.
 *
 * `conditional` 给出各探查点的条件效应，`index` 表示 W 每增加一个单位，间接效应改变多少。
 */
export function moderatedMediation(
  x: number[],
  m: number[],
  y: number[],
  w: number[],
  options: ModeratedMediationOptions = {},
) {
  const {
    controls = [],
    stage = 'first',
    bootstrap: B = 1000,
    seed = 2026,
    reference,
    onProgress,
  } = options
  checkBootstrap(B, seed)
  if (stage !== 'first' && stage !== 'second')
    throw new RangeError(tx('请选择调节阶段', 'Choose first or second stage'))
  const first = stage === 'first'
  columns([x, m, y, w, ...controls], 4, controls.length + (first ? 5 : 6))
  const meanW = mean(w),
    sd = std(w)
  if (!(sd > 0)) throw new RangeError(tx('调节变量缺少变异', 'Constant moderator'))
  const binary = reference !== undefined
  const levels = new Set(w)
  if (binary && (levels.size !== 2 || !levels.has(reference)))
    throw new RangeError(
      tx('请检查二分类调节变量的参照组', 'Choose a valid reference for a binary moderator'),
    )
  const points = binary
    ? [reference, ...[...levels].filter((v) => v !== reference)]
    : (options.points ?? [meanW - sd, meanW, meanW + sd])
  vector(points)
  if (points.length > 10)
    throw new RangeError(tx('至多 10 个调节变量取值', 'Use at most ten moderator values'))
  const encode = (value: number) => (binary ? Number(value !== reference) : value - meanW)
  const result = conditional(
    {
      columns: [x, m, y, w.map(encode), ...controls].map((col) => new Float64Array(col)),
      first,
      B,
      seed,
      probes: points.map(encode),
    },
    onProgress,
  )
  const { effects, used, a, b } = result
  return {
    a,
    b,
    used,
    index: estimateCI(effects[0]),
    direct: estimateCI(effects[1]),
    conditional: points.map((at, i) => ({
      at,
      slope: estimateCI(effects[i + 2]),
      indirect: estimateCI(effects[i + 2 + points.length]),
    })),
  }
}
