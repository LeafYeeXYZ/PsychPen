export * from './core/latent/index.ts'
export type { Edge, Estimator } from './core/latent/data.ts'

export * from './core/latent/prepare.ts'
export * from './core/latent/columns.ts'
export * from './core/latent/structural.ts'

import type { Observation } from './core/groups.ts'
import type { Estimator } from './core/latent/data.ts'
import { latentModel } from './core/latent/index.ts'
import {
  invarianceLevels,
  prepareCfa,
  prepareSem,
  type CfaPreparationOptions,
} from './core/latent/prepare.ts'
import { tx } from './locale.ts'

/**
 * Map each factor to its indicator column names, listing the marker first.
 * 将每个因子映射到指标列名列表，标记指标排在首位。
 */
export type Factors = Readonly<Record<string, readonly string[]>>
interface ModelOptions {
  estimator?: Estimator
  missing?: 'listwise' | 'fiml'
  group?: string
  onProgress?: (message: string) => void
}

export interface CFAOptions extends ModelOptions {
  factors: Factors
  compare?: boolean
  /**
   * Estimate item intercepts. Defaults to false for single-group ML/MLR with listwise deletion.
   * Multigroup ML/MLR and FIML require a mean structure. Omit this option for WLSMV.
   * 估计题项截距。单组 ML/MLR 采用整行删除时默认关闭。多组 ML/MLR 和 FIML 必须包含均值结构。使用 WLSMV 时省略此项。
   */
  meanStructure?: boolean
  invariance?: CfaPreparationOptions['invariance']
}
export interface SEMOptions extends ModelOptions {
  factors?: Factors
  /** Map each outcome to its predictors. 将每个因变量映射到其预测变量列表。 */
  equations: Readonly<Record<string, readonly string[]>>
  covariances?: readonly (readonly [string, string])[]
  bootstrap?: number
  seed?: number
}
function factorList(factors: Factors) {
  return Object.entries(factors).map(([name, items]) => ({ name, items: [...items] }))
}
function fitStatistics([chiSquare, df, p, cfi, tli, rmsea, low, high, srmr, aic, bic]: number[]) {
  const rmseaCI: [number, number] = [low, high]
  return { chiSquare, df, p, cfi, tli, rmsea, rmseaCI, srmr, aic, bic }
}
function cfaFit([status, ...values]: number[]) {
  return { converged: status > 0, proper: status === 2, ...fitStatistics(values) }
}
function observations(labels: string[], counts: number[]) {
  return {
    n: counts.reduce((s, n) => s + n, 0),
    groups: labels.map((name, i) => ({ name, n: counts[i] })),
  }
}
function estimate([value, se, z, p, low, high]: number[]) {
  const ci: [number, number] = [low, high]
  return { estimate: value, se, z, p, ci }
}
function comparison([chiSquare, df, p]: number[]) {
  return { chiSquare, df, p }
}
function validateModel({ group, estimator, missing }: ModelOptions) {
  if (group !== undefined && !group.trim())
    throw new RangeError(tx('请指定一个分组列', 'Supply a group column name'))
  if (estimator !== undefined && !['ML', 'MLR', 'WLSMV'].includes(estimator))
    throw new RangeError(tx('请选择估计方法', 'Choose ML, MLR or WLSMV'))
  if (missing !== undefined && missing !== 'listwise' && missing !== 'fiml')
    throw new RangeError(tx('请指定缺失值处理方式', 'Choose listwise or fiml'))
}

/**
 * Fit a confirmatory factor model to one record per participant. Set `group` to the grouping
 * column name to test measurement invariance. With WLSMV, a single group uses Delta with
 * marker indicators. Multiple groups use Theta with factor variances initially fixed at 1.
 *
 * 做验证性因素分析时，每名被试传入一条记录。用 `group` 指定分组列名，可检验组间测量等价性。
 * 使用 WLSMV 时，单组模型采用 Delta 参数化，以每个因子的首题定标。
 * 多组模型采用 Theta 参数化，初始模型将各因子的方差固定为 1。
 */
export function cfa<T extends { [K in keyof T]: Observation[string] }>(
  rows: readonly T[],
  options: CFAOptions,
) {
  validateModel(options)
  const {
    estimator = 'MLR',
    missing = 'listwise',
    factors,
    group,
    compare,
    invariance,
    onProgress,
  } = options
  if (invariance !== undefined && !invarianceLevels.includes(invariance))
    throw new RangeError(tx('请选择等价性检验层级', 'Choose a valid invariance level'))
  const { input, labels, items, groupLabels, orderedGroups } = prepareCfa(rows, {
    estimator,
    missing,
    group,
    compare,
    meanStructure: options.meanStructure,
    invariance,
    factors: factorList(factors),
  })
  const result = latentModel(input, onProgress)
  const levels = [
    'configural',
    ...(orderedGroups ? ['thresholds'] : []),
    'metric',
    'scalar',
    'strict',
  ]
  return {
    ...observations(groupLabels, result.n),
    estimator,
    fit: cfaFit(result.fit),
    singleFactor: result.single && cfaFit(result.single),
    loadings: result.loadings.map(([g, f, item, value, se, z, p, standardized]) => ({
      group: groupLabels[g - 1],
      factor: labels[f - 1],
      item: items[item - 1],
      estimate: value,
      se,
      z,
      p,
      standardized,
    })),
    correlations: result.correlations.map(([g, a, b, r]) => ({
      group: groupLabels[g - 1],
      first: labels[a - 1],
      second: labels[b - 1],
      r,
    })),
    quality: result.quality.map(([g, f, cr, ave]) => ({
      group: groupLabels[g - 1],
      factor: labels[f - 1],
      cr,
      ave,
    })),
    htmt: result.htmt.map(([g, a, b, value]) => ({
      group: groupLabels[g - 1],
      first: labels[a - 1],
      second: labels[b - 1],
      value,
    })),
    invariance: result.steps.map((step) => ({
      level: levels[step.level],
      fit: cfaFit(step.fit),
      difference: comparison(step.diff),
    })),
    means: result.means.map(([g, f, ...values]) => ({
      group: groupLabels[g - 1],
      factor: labels[f - 1],
      ...estimate(values),
    })),
    unstableMeans: result.unstable,
  }
}

/**
 * Fit a path model for observed variables or a structural equation model with latent variables.
 * In `equations`, list the predictors for each outcome. `paths` gives regression coefficients
 * and `effects` gives indirect and total effects.
 *
 * 拟合观测变量路径模型或含潜变量的结构方程模型。
 * 在 `equations` 中为每个因变量列出预测变量。`paths` 给出回归系数，`effects` 给出间接效应和总效应。
 */
export function sem<T extends { [K in keyof T]: Observation[string] }>(
  rows: readonly T[],
  options: SEMOptions,
) {
  validateModel(options)
  const {
    estimator = 'MLR',
    missing = 'listwise',
    factors = {},
    group,
    equations,
    covariances,
    bootstrap,
    seed,
    onProgress,
  } = options
  const { input, groupLabels, names, edges, effects } = prepareSem(rows, {
    estimator,
    missing,
    group,
    seed,
    B: bootstrap,
    factors: factorList(factors),
    equations: Object.entries(equations).map(([outcome, predictors]) => ({
      outcome,
      predictors: [...predictors],
    })),
    covariances: covariances?.map((pair) => [...pair]),
  })
  const result = latentModel(input, onProgress)
  // Bootstraps index regression paths first, followed by derived effects.
  const terms = [
    ...edges.map(({ from, to }) => ({ kind: 'path' as const, nodes: [from, to] })),
    ...effects.map(({ kind, nodes }) => ({ kind, nodes })),
  ]
  return {
    ...observations(groupLabels, result.n),
    estimator,
    fit: fitStatistics(result.fit),
    paths: result.paths.map(([g, i, ...values]) => ({
      group: groupLabels[g - 1],
      ...edges[i - 1],
      ...estimate(values),
      standardized: values[6],
    })),
    effects: result.effects.map(([g, i, ...values]) => ({
      group: groupLabels[g - 1],
      kind: effects[i - 1].kind,
      nodes: effects[i - 1].nodes,
      ...estimate(values),
      standardized: values[6],
    })),
    loadings: result.loadings.map(([g, a, b, value, se, z, p, standardized]) => ({
      group: groupLabels[g - 1],
      factor: names[a - 1],
      item: names[b - 1],
      estimate: value,
      se,
      z,
      p,
      standardized,
    })),
    covariances: result.covariances.map(([g, a, b, value, se, z, p, standardized]) => ({
      group: groupLabels[g - 1],
      first: names[a - 1],
      second: names[b - 1],
      estimate: value,
      se,
      z,
      p,
      standardized,
    })),
    r2: result.r2.map(([g, i, r2]) => ({ group: groupLabels[g - 1], variable: names[i - 1], r2 })),
    differences: result.diff.map(([g, i, ...values]) => ({
      group: groupLabels[g - 1],
      ...edges[i - 1],
      ...estimate(values),
    })),
    likelihoodRatio: comparison(result.lrt),
    bootstrap: result.boot && {
      used: result.boot.used,
      effects: result.boot.rows.map(([g, i, se, low, high]) => ({
        group: groupLabels[g - 1],
        ...terms[i - 1],
        se,
        ci: [low, high] as [number, number],
      })),
    },
  }
}
