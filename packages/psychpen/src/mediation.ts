export * from './core/mediation/index.ts'
export * from './core/mediation/conditional.ts'
export * from './core/mediation/multiple.ts'
export * from './core/mediation/paths.ts'

import { mean, std } from './core/base.ts'
import { conditional } from './core/mediation/conditional.ts'
import { multiple } from './core/mediation/multiple.ts'
import { mediationPaths } from './core/mediation/paths.ts'
import { SimpleMediationModel } from './core/mediation/simple.ts'
import { generator } from './distributions.ts'
import { tx } from './locale.ts'
import { checkAlpha, columns, groupCodes, seedValue, type Group, vector } from './validation.ts'

interface BootstrapOptions {
  bootstrap?: number
  seed?: number
  controls?: number[][]
  onProgress?: (done: number, total: number) => void
}
function draws(B: number, seed: number) {
  seedValue(seed)
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new RangeError(tx('重抽样次数应为 100 至 100000', 'Use 100–100,000 bootstrap samples'))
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
 * @param options - Set `bootstrap` to 100–100,000 for percentile intervals. The interval for the indirect effect is `intervals.ab`.
 * 将 `bootstrap` 设为 100 至 100,000 次可计算百分位置信区间，其中 `intervals.ab` 是间接效应的区间。
 */
export function mediation(
  x: number[],
  m: number[],
  y: number[],
  { bootstrap = 0, seed = 2026, alpha = 0.05 } = {},
) {
  columns([x, m, y], 3, 4)
  checkAlpha(alpha)
  if (bootstrap !== 0) draws(bootstrap, seed)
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

export interface MultipleMediationOptions extends BootstrapOptions {
  serial?: boolean
  group?: Group[]
}

/**
 * Estimate each indirect effect in a parallel model by default. Set `serial: true` to link up to eight
 * mediators in input order. Paths index X as 0, mediators as 1 through k and Y as k + 1.
 *
 * 默认按平行中介模型估计各条路径的间接效应。设 `serial: true` 可按输入顺序拟合链式中介模型，
 * 最多支持八个中介变量。路径中 X 的索引为 0，中介变量为 1 至 k，Y 为 k + 1。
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
  draws(B, seed)
  const nM = mediators.length
  if (!nM || (serial && nM > 8))
    throw new RangeError(
      tx('请检查中介变量个数', 'Supply at least one mediator, up to eight for serial paths'),
    )
  const data = [x, ...mediators, y, ...controls]
  const n = columns(data, 3, data.length + 1)
  const { levels, codes } = group ? groupCodes(group, n) : { levels: [0], codes: x.map(() => 0) }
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

export interface ModeratedMediationOptions extends BootstrapOptions {
  stage?: 'first' | 'second'
  /** Probe values on the original scale of continuous W. 连续调节变量 W 在原始量尺上的探查点。 */
  points?: number[]
  /** For binary W, this level is coded 0 and the other level 1. W 为二分类变量时，指定的参照组编码为 0，另一组编码为 1。 */
  reference?: number
}

/**
 * Estimate how the indirect effect changes with W. By default W moderates X → M.
 * Set `stage: 'second'` for M → Y. For binary W, specify the reference group in `reference`.
 * `index` gives the change in the indirect effect per unit increase in W.
 *
 * 估计间接效应如何随 W 变化。默认由 W 调节 X → M 路径，设 `stage: 'second'` 可改为调节 M → Y 路径。
 * W 为二分类变量时，用 `reference` 指定参照组。`index` 表示 W 每增加一个单位，间接效应改变多少。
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
  draws(B, seed)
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
