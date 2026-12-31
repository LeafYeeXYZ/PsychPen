/**
 * Specify and fit confirmatory factor models, path models and structural equation models.
 *
 * 设定并拟合验证性因素模型、路径模型和结构方程模型。
 *
 * @module sem
 */

export {
  latentModel,
  type CfaInput,
  type SemInput,
  type LatentInput,
  type CfaResult,
  type SemResult,
} from './core/latent/index.ts'
export type { Edge, Estimator } from './core/latent/data.ts'
export type { CfaRelease } from './core/latent/partial.ts'

export {
  prepareCfa,
  prepareSem,
  invarianceLevels,
  type CfaPreparationOptions,
} from './core/latent/prepare.ts'
export { structuralModel, type StructuralOptions } from './core/latent/structural.ts'

import type { Observation } from './core/groups.ts'
import type { Estimator } from './core/latent/data.ts'
import { latentModel } from './core/latent/index.ts'
import { pairwiseMeans } from './core/latent/partial.ts'
import {
  invarianceLevels,
  prepareCfa,
  prepareSem,
  type CfaPreparationOptions,
} from './core/latent/prepare.ts'
import type { StructuralOptions } from './core/latent/structural.ts'
import { tx } from './locale.ts'

/**
 * List the indicator columns for each factor. If a marker sets the scale, list it first.
 *
 * 每个因子对应一组指标列名。用标记指标定标时，将其排在首位。
 */
export type Factors = Readonly<Record<string, readonly string[]>>

/**
 * Estimation and data handling shared by CFA and SEM.
 *
 * CFA 与 SEM 共用的估计方法和数据处理设置。
 */
interface ModelOptions {
  /**
   * Use ML or MLR (default) for continuous data. WLSMV requires ordinal indicators,
   * ordered SEM outcomes or both.
   *
   * 连续数据使用 ML 或 MLR（默认）。WLSMV 需要有序测量指标、有序 SEM 因变量或两者。
   */
  estimator?: Estimator
  /**
   * Drop rows missing any model variable by default. ML and MLR allow `fiml` to use
   * partially observed rows. WLSMV requires complete rows.
   *
   * 默认删除任一模型变量缺失的记录。ML 或 MLR 可用 `fiml` 保留部分缺失的记录。WLSMV 仅使用完整记录。
   */
  missing?: 'listwise' | 'fiml'
  /**
   * Grouping column name for multigroup analysis. Rows without a group label are excluded.
   *
   * 多组分析的分组列名。缺少组别标签的记录不参与分析。
   */
  group?: string
  /**
   * Receive progress messages during model fitting.
   *
   * 拟合模型时接收进度提示。
   *
   * @param message - Current model, hypothesis test or bootstrap progress.
   *
   * 当前拟合的模型、正在进行的假设检验或重抽样进度。
   */
  onProgress?: (message: string) => void
}

/**
 * Measurement model, comparison model and invariance tests for confirmatory factor analysis.
 *
 * 验证性因素分析的测量模型、竞争模型和等价性检验设置。
 */
export interface CFAOptions extends ModelOptions {
  /**
   * Assign at least three items for a single factor or at least two per factor for multiple factors.
   *
   * 单因子模型至少指定三道题，多因子模型每个因子至少指定两道题。
   */
  factors: Factors
  /**
   * Also fit a one-factor model for comparison when the specified model has multiple factors. Defaults to false.
   *
   * 指定多个因子时，另拟合单因子模型以供比较。默认关闭。
   */
  compare?: boolean
  /**
   * Set to true to estimate item intercepts. Single-group ML and MLR with listwise deletion
   * fit only the covariance matrix by default.
   * Multigroup ML or MLR and FIML require a mean structure. Omit this option for WLSMV,
   * which estimates item thresholds.
   *
   * 设为 true 可估计题目截距。单组 ML 或 MLR 采用整行删除时默认只拟合协方差矩阵。
   * 多组 ML 或 MLR 和使用 FIML 的模型须包含均值结构。WLSMV 估计题目阈值，须省略此项。
   */
  meanStructure?: boolean
  /**
   * Highest invariance level to test across groups. Defaults to strict invariance.
   *
   * 组间测量等价性检验的最高层级，默认为严格等价。
   */
  invariance?: CfaPreparationOptions['invariance']
  /**
   * Group label used for scaling and mean comparisons. Defaults to the first sorted group.
   *
   * 用于定标和潜均值比较的参照组标签。默认取排序后的第一组。
   */
  referenceGroup?: string
  /**
   * Free item parameters by group. Retain at least two anchor items per factor and group.
   *
   * 按组释放题目参数。每组每个因子至少保留两道锚题。
   */
  release?: CfaPreparationOptions['release']
}

/**
 * Measurement and structural equations, residual covariances and bootstrap settings.
 *
 * 测量方程、结构方程、残差协方差与重抽样设置。
 */
export interface SEMOptions extends ModelOptions {
  /**
   * Observed outcomes with 2–8 ordered categories for WLSMV. Use the same categories across
   * groups. Regressions use a continuous latent response with unit residual variance.
   *
   * WLSMV 下有 2 至 8 个有序类别的观测因变量，各组须使用相同类别。
   * 回归采用残差方差固定为 1 的连续潜在反应。
   */
  orderedOutcomes?: readonly string[]
  /**
   * Assign at least two indicators per latent variable. Omit for observed-variable path analysis.
   *
   * 每个潜变量至少指定两个指标。仅用观测变量做路径分析时省略。
   */
  factors?: Factors
  /**
   * List the predictors for each outcome. Use latent variable names in place of their indicators.
   *
   * 为每个因变量列出预测变量。涉及潜变量时填写潜变量名，不填其测量指标。
   */
  equations: Readonly<Record<string, readonly string[]>>
  /**
   * Pairs of indicators or endogenous variables whose residuals may covary. Exogenous variables covary by default.
   *
   * 指定允许残差相关的指标或内生变量对。外生变量间默认允许相关。
   */
  covariances?: readonly (readonly [string, string])[]
  /**
   * Blocks of equal raw coefficients. Use [predictor, outcome, group] or omit the group for all groups.
   * Each group-specific path may appear only once.
   *
   * 每个区块内的非标准化系数设为相等。按预测变量、因变量、组别的顺序指定路径，省略组别表示所有组。
   * 每组的每条路径只可指定一次。
   */
  equalPaths?: StructuralOptions['equalPaths']
  /**
   * Differences between specific indirect routes with the same endpoints. Supply both group
   * labels for a selected comparison or omit both to compare within each group.
   *
   * 起终点相同的特定间接效应之差。指定两个组别标签以选择比较对象，均省略则分别在各组内比较。
   */
  indirectContrasts?: StructuralOptions['indirectContrasts']
  /**
   * For bootstrap intervals, use ML and an integer from 100 to 10,000. The default of 0 disables resampling.
   *
   * 要计算 Bootstrap 置信区间，请使用 ML，并指定 100 至 10,000 之间的整数。默认值为 0，表示不重抽样。
   */
  bootstrap?: number
  /**
   * Integer random seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 随机种子，取 0 至 2,147,483,647 之间的整数，默认为 2026。
   */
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
function estimate(row: number[], i = 0) {
  return {
    /**
     * Estimate in the original units.
     *
     * 原始量尺上的估计值。
     */
    estimate: row[i],
    /**
     * Standard error in the original units.
     *
     * 原始量尺上的标准误。
     */
    se: row[i + 1],
    /**
     * Estimate divided by its standard error. NaN for a zero standard error.
     *
     * 估计值除以标准误。标准误为零时返回 NaN。
     */
    z: row[i + 2],
    /**
     * Two-sided normal-test probability. NaN when z is undefined.
     *
     * 双侧正态检验的 p 值。z 无定义时返回 NaN。
     */
    p: row[i + 3],
    /**
     * 95% normal confidence limits in the original units.
     *
     * 原始量尺上的 95% 正态近似置信区间上下限。
     */
    ci: [row[i + 4], row[i + 5]] as [number, number],
  }
}
function pathEstimate(row: number[], [standardizedSE, lower, upper]: number[]) {
  return {
    ...estimate(row, 2),
    /**
     * Standardized estimate. Contrasts subtract the two group-specific standardized effects.
     *
     * 标准化估计值。对比取各自在组内标准化后的效应之差。
     */
    standardized: row[8],
    /**
     * Delta-method standard error including uncertainty in model-implied SDs.
     *
     * Delta 法标准误，计入模型隐含标准差的抽样变异。
     */
    standardizedSE,
    /**
     * 95% normal confidence limits on the standardized scale.
     *
     * 标准化量尺上的 95% 正态近似置信区间上下限。
     */
    standardizedCI: [lower, upper] as [number, number],
  }
}
function comparison([chiSquare, df, p]: number[]) {
  return {
    /**
     * Chi-square difference, adjusted for MLR or WLSMV.
     *
     * 卡方差异统计量，MLR 或 WLSMV 下为校正值。
     */
    chiSquare,
    /**
     * Difference in degrees of freedom.
     *
     * 自由度之差。
     */
    df,
    /**
     * Upper-tail probability for the joint comparison.
     *
     * 联合比较的右尾概率。
     */
    p,
  }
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
 * Fit a confirmatory factor model. In a single group, the first item sets each factor’s scale.
 * WLSMV uses Delta for one group and Theta with initial unit factor variances for multiple groups.
 *
 * 拟合验证性因素模型。单组模型以每个因子的首题定标。WLSMV 在单组时采用 Delta 参数化，
 * 多组时采用 Theta 参数化并在初始模型中将各因子的方差固定为 1。
 *
 * @typeParam T - Participant record keyed by item and optional group column names.
 *
 * 以题目列名和可选分组列名为键的被试记录类型。
 *
 * @param rows - One record per participant. In each group, usable records must outnumber items.
 *
 * 每名被试一条记录。各组的有效记录数须大于题目数。
 *
 * @param options - List items by factor in `factors`. Set `group` to test measurement invariance.
 *
 * 在 `factors` 中按因子列出题目。指定 `group` 可检验组间测量等价性。
 *
 * @returns Fit statistics in `fit`, factor loadings in `loadings`, and composite reliability
 * and average variance extracted in `quality`.
 *
 * `fit` 给出拟合指标，`loadings` 给出因子载荷，`quality` 给出组合信度和平均方差提取量。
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
    referenceGroup: options.referenceGroup,
    release: options.release,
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
    pairwiseMeans: pairwiseMeans(
      result.pairwiseMeans,
      groupLabels,
      labels,
      !!input.release?.some((term) => term.parameter !== 'residual'),
    ),
  }
}

/**
 * Fit a path model or a structural equation model with latent variables.
 * Standardized estimates and intervals account for variation in model-implied standard deviations.
 * WLSMV uses Theta with ordered outcomes or multiple groups and Delta otherwise. Multigroup
 * WLSMV assumes equal indicator loadings and thresholds, with marker loadings fixed to one.
 * Its `likelihoodRatio` field reports the Satorra (2000) adjusted difference test.
 *
 * 拟合观测变量路径模型或含潜变量的结构方程模型。标准化估计的区间计入模型隐含标准差的抽样变异。
 * WLSMV 在有序因变量或多组模型下采用 Theta 参数化，其余情况用 Delta。多组 WLSMV 假定
 * 题项载荷和阈值跨组相等，标记题载荷固定为 1。`likelihoodRatio` 给出 Satorra（2000）校正差异检验。
 *
 * @typeParam T - Participant record keyed by observed column names.
 *
 * 以观测列名为键的被试记录类型。
 *
 * @param rows - One record per participant. In each group, usable records must outnumber observed model variables.
 *
 * 每名被试一条记录。各组的有效记录数须大于模型中的观测变量数。
 *
 * @param options - List predictors by outcome in `equations`. Omit `factors` for observed-variable path analysis.
 *
 * 在 `equations` 中为每个因变量列出预测变量。仅用观测变量做路径分析时省略 `factors`。
 *
 * @returns Regression coefficients in `paths` and indirect and total effects in `effects`.
 * With `equalPaths`, these describe the constrained fit. `differences` and block Wald tests
 * use the free model. `likelihoodRatio` compares the two.
 *
 * `paths` 给出回归系数，`effects` 给出间接效应和总效应。使用 `equalPaths` 时，这些结果来自约束模型，
 * `differences` 与各区块 Wald 检验使用自由模型，`likelihoodRatio` 比较这两个模型。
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
    orderedOutcomes: options.orderedOutcomes,
    equalPaths: options.equalPaths,
    indirectContrasts: options.indirectContrasts,
    factors: factorList(factors),
    equations: Object.entries(equations).map(([outcome, predictors]) => ({
      outcome,
      predictors: [...predictors],
    })),
    covariances: covariances?.map((pair) => [...pair]),
  })
  const result = latentModel(input, onProgress)
  function contrast([g, i, h, j]: number[]) {
    return {
      /**
       * Group of the first indirect effect.
       *
       * 第一条间接效应所在组。
       */
      firstGroup: groupLabels[g - 1],
      /**
       * First route, from predictor through mediators to outcome.
       *
       * 第一条路径，依次列出预测变量、中介变量和因变量。
       */
      first: effects[i - 1].nodes,
      /**
       * Group of the subtracted effect.
       *
       * 被减去的效应所在组。
       */
      secondGroup: groupLabels[h - 1],
      /**
       * Route subtracted from the first, in node order.
       *
       * 第二条路径的节点序列，其效应从第一条路径的效应中减去。
       */
      second: effects[j - 1].nodes,
    }
  }
  // Bootstraps index regression paths first, followed by derived effects.
  const terms = result.boot
    ? [
        ...edges.map(({ from, to }) => ({ kind: 'path' as const, nodes: [from, to] })),
        ...effects.map(({ kind, nodes }) => ({ kind, nodes })),
      ]
    : []
  return {
    ...observations(groupLabels, result.n),
    estimator,
    fit: fitStatistics(result.fit),
    /**
     * Regression paths in the fitted model, including any equality constraints.
     *
     * 拟合模型的回归路径，已应用指定的相等约束。
     */
    paths: result.paths.map((row, k) => ({
      group: groupLabels[row[0] - 1],
      ...edges[row[1] - 1],
      ...pathEstimate(row, result.standardizedPaths[k]),
    })),
    /**
     * Specific indirect, total indirect and total effects in the fitted model.
     *
     * 拟合模型的特定间接效应、总间接效应和总效应。
     */
    effects: result.effects.map((row, k) => ({
      group: groupLabels[row[0] - 1],
      kind: effects[row[1] - 1].kind,
      nodes: effects[row[1] - 1].nodes,
      ...pathEstimate(row, result.standardizedEffects[k]),
    })),
    /**
     * First minus second indirect effect. If equality fixes the difference at zero, both limits are zero and z and p are NaN.
     *
     * 第一条路径的间接效应减去第二条的间接效应。若相等约束使差值恒为零，区间两端均为零，z 和 p 返回 NaN。
     */
    contrasts: result.contrasts.map((row) => ({
      ...contrast(row),
      ...pathEstimate(row.slice(2), row.slice(11)),
    })),
    /**
     * One joint Wald test per equality set in the unconstrained model. Empty if the free fit is unavailable.
     *
     * 在自由模型中对每组相等约束做一次联合 Wald 检验。无法获得自由解时返回空数组。
     */
    pathTests: result.pathTests.map(({ differences, chiSquare, df, p }) => ({
      /**
       * Joint Wald statistic. NaN for a singular covariance of differences.
       *
       * 联合 Wald 统计量。差值的协方差矩阵奇异时返回 NaN。
       */
      chiSquare,
      /**
       * Number of independent path differences tested.
       *
       * 检验的独立路径差值个数。
       */
      df,
      /**
       * Upper-tail probability. NaN when the test is unavailable.
       *
       * 右尾概率。无法检验时返回 NaN。
       */
      p,
      /**
       * Each remaining unstandardized coefficient minus the first in its set.
       *
       * 同组约束中其余各非标准化系数分别减去首个系数。
       */
      differences: differences.map(([g, i, h, j, ...values]) => ({
        group: groupLabels[g - 1],
        ...edges[i - 1],
        /**
         * Group and direction of the first path in this equality set.
         *
         * 本组约束中首条路径的组别和方向。
         */
        reference: { group: groupLabels[h - 1], ...edges[j - 1] },
        ...estimate(values),
      })),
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
    /**
     * Free-model path coefficients minus their counterparts in the first group.
     *
     * 自由模型中各组路径系数减去首组对应的系数。
     */
    differences: result.diff.map(([g, i, ...values]) => ({
      group: groupLabels[g - 1],
      ...edges[i - 1],
      ...estimate(values),
    })),
    /**
     * Joint comparison with the free model for the specified restrictions or, by default, all paths across groups. Fields are NaN if unavailable.
     *
     * 将指定约束与自由模型作联合比较，默认检验所有路径跨组相等。无法比较时各字段返回 NaN。
     */
    likelihoodRatio: comparison(result.lrt),
    /**
     * Resampling results in original units. Undefined when disabled. Both arrays are empty below 90% valid draws.
     *
     * 原始量尺上的重抽样结果。未启用时返回 undefined。有效比例低于 90% 时两个数组均为空。
     */
    bootstrap: result.boot && {
      /**
       * Number of draws valid in every group.
       *
       * 所有组均有效的重抽样次数。
       */
      used: result.boot.used,
      /**
       * Paired differences in the same order and direction as contrasts.
       *
       * 配对差值，顺序和方向与 contrasts 一致。
       */
      contrasts: result.boot.contrasts.map(([se, low, high], i) => ({
        ...contrast(result.contrasts[i]),
        /**
         * Standard deviation across valid draws.
         *
         * 有效重抽样估计值的标准差。
         */
        se,
        /**
         * 95% percentile interval, from the 2.5th to the 97.5th percentile.
         *
         * 95% 百分位区间，取第 2.5 和第 97.5 百分位数。
         */
        ci: [low, high] as [number, number],
      })),
      /**
       * Match each interval to a regression path or derived effect by `group`, `kind` and `nodes`.
       *
       * 用 `group`、`kind` 和 `nodes` 将各区间对应到回归路径或派生效应。
       */
      effects: result.boot.rows.map(([g, i, se, low, high]) => ({
        group: groupLabels[g - 1],
        ...terms[i - 1],
        /**
         * Standard deviation across valid draws.
         *
         * 有效重抽样估计值的标准差。
         */
        se,
        /**
         * 95% percentile interval, from the 2.5th to the 97.5th percentile.
         *
         * 95% 百分位区间，取第 2.5 和第 97.5 百分位数。
         */
        ci: [low, high] as [number, number],
      })),
    },
  }
}

export {
  fitSem,
  compareSem,
  type SemMoments,
  type SemFit,
  type SemComparison,
} from './core/latent/advanced.ts'
export type { SemModel, SemTerm } from './core/latent/specification.ts'
export type { SemDiagnostics } from './core/latent/diagnostics.ts'
export {
  measurementModel,
  fitMeasurement,
  type MeasurementOptions,
  type MeasurementFit,
} from './core/latent/measurement.ts'
export type { MeasurementValidity } from './core/latent/validity.ts'
export { fitEsem, type EsemOptions, type EsemFit } from './core/latent/esem.ts'
export {
  longitudinalInvariance,
  type LongitudinalOptions,
  type LongitudinalFit,
} from './core/latent/longitudinal.ts'
export {
  secondOrderInvariance,
  type SecondOrderOptions,
  type SecondOrderFit,
} from './core/latent/secondOrder.ts'
export { fitMimic, type MimicOptions, type MimicFit } from './core/latent/mimic.ts'
export {
  fitLatentInteraction,
  type LatentInteractionOptions,
  type LatentInteractionFit,
} from './core/latent/interaction.ts'
