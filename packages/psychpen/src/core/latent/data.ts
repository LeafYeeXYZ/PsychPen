import { tx } from '../../locale.ts'
import { symmetric, type Matrix } from '../matrix.ts'
import { standardizedGroups } from '../moments.ts'

/**
 * Maximum likelihood (ML), robust maximum likelihood (MLR) or mean- and variance-adjusted weighted least squares (WLSMV).
 *
 * 最大似然法（ML）、稳健最大似然法（MLR）或均值和方差校正的加权最小二乘法（WLSMV）。
 */
export type Estimator = 'ML' | 'MLR' | 'WLSMV'
/**
 * Observed variables for one group, one column per variable.
 *
 * 一组被试的观测数据，每个变量一列。
 *
 * @inline
 */
export type Columns = Float64Array[]
/**
 * Pair of zero-based variable indices. Observed variables precede latent variables.
 *
 * 一对变量索引，从 0 开始。观测变量排在潜变量之前。
 */
export type Edge = [number, number]

/**
 * Grouped observations and estimation settings shared by CFA and SEM.
 *
 * CFA 和 SEM 共用的分组观测数据和估计设置。
 */
export interface ModelInput {
  /**
   * One array of columns per group. List indicators by factor before other observed variables.
   *
   * 每组一个列数组。先按因子排列各指标列，再放其他观测变量列。
   */
  groups: Columns[]
  /**
   * Number of indicators for each factor in column order. Use an empty array for path analysis.
   *
   * 按列顺序列出各因子的指标数。仅含观测变量的路径分析传入空数组。
   */
  sizes: number[]
  /**
   * Estimation method. WLSMV treats the indicators as ordinal.
   *
   * 模型估计方法。WLSMV 将测量指标视为有序变量。
   */
  estimator: Estimator
  /**
   * Retain partially observed rows for ML or MLR, marking missing values with `NaN`.
   *
   * 用 ML 或 MLR 估计时保留部分缺失的记录，以 `NaN` 标记缺失值。
   */
  fiml: boolean
}

/**
 * Grouped columns and model comparisons prepared by `prepareCfa`.
 *
 * `prepareCfa` 整理的分组数据列和模型比较设置。
 */
export interface CfaInput extends ModelInput {
  /**
   * Select confirmatory factor analysis.
   *
   * 指定验证性因素分析。
   */
  kind: 'cfa'
  /**
   * Estimate item intercepts. Multigroup ML/MLR and FIML always include a mean structure.
   * Omit this option for WLSMV.
   *
   * 估计题目截距。多组 ML、MLR 及 FIML 模型必须包含均值结构。使用 WLSMV 时省略此项。
   */
  meanStructure?: boolean
  /**
   * Fit a one-factor alternative for a multifactor model.
   *
   * 为多因子模型拟合单因子竞争模型。
   */
  compare: boolean
  /**
   * Invariance tests after the configural model. Metric, scalar and strict use 1–3 for ML/MLR
   * and 2–4 for WLSMV, where 1 tests thresholds.
   *
   * 形态等价模型之后的检验步骤。弱、强和严格等价在 ML/MLR 下依次编号为 1–3，
   * 在 WLSMV 下依次编号为 2–4，编号 1 表示阈值等价。
   */
  steps: number[]
  /**
   * Item constraints to release, using zero-based group, item and threshold indices.
   *
   * 待释放的题目约束，组别、题目和阈值均从 0 开始编号。
   */
  release?: {
    /**
     * Nonreference group index.
     *
     * 非参照组编号。
     */
    group: number
    /**
     * Item column index.
     *
     * 题目列编号。
     */
    item: number
    /**
     * Parameter freed in this group.
     *
     * 在该组释放的参数。
     */
    parameter: 'loading' | 'intercept' | 'threshold' | 'residual'
    /**
     * Threshold index. Omit for all thresholds of this item.
     *
     * 阈值编号。省略时释放该题的全部阈值。
     */
    threshold?: number
  }[]
}

/**
 * Grouped columns and indexed structural equations prepared by `prepareSem`.
 *
 * `prepareSem` 整理的分组数据列和用索引表示的结构方程。
 */
export interface SemInput extends ModelInput {
  /**
   * Number of ordered outcome columns immediately after the indicators. Defaults to zero.
   *
   * 紧随测量指标的有序因变量列数，默认为零。
   */
  nOrderedOutcomes?: number
  /**
   * Select structural equation modeling or observed-variable path analysis.
   *
   * 指定结构方程模型或观测变量路径分析。
   */
  kind: 'sem'
  /**
   * Regression paths as `[outcome, predictor]` index pairs.
   *
   * 回归路径的索引对，依次为因变量和预测变量。
   */
  paths: Edge[]
  /**
   * Pairs of exogenous variables or residuals whose covariances are estimated.
   *
   * 需要估计协方差的外生变量对或残差对。
   */
  covariances: Edge[]
  /**
   * Each effect sums products of path coefficients. Each product lists zero-based indices into `paths`.
   *
   * 每个效应是若干路径系数乘积之和。每个乘积列出对应路径在 `paths` 中从 0 开始的索引。
   */
  effects: number[][][]
  /**
   * Blocks of equal coefficients as zero-based [group, path] pairs.
   *
   * 每个区块中的系数设为相等，每项依次给出从 0 开始的组别和路径索引。
   */
  equalPaths?: Edge[][]
  /**
   * Pairs of indirect effects to subtract. Each effect uses zero-based [group, effect] indices.
   *
   * 需相减的间接效应对。每项依次给出从 0 开始的组别和效应索引。
   */
  indirectContrasts?: [Edge, Edge][]
  /**
   * Number of bootstrap samples for ML, or 0 to skip resampling.
   *
   * ML 估计的 Bootstrap 重抽样次数，0 表示不重抽样。
   */
  B: number
  /**
   * Random seed for resampling within groups.
   *
   * 组内重抽样的随机种子。
   */
  seed: number
}

/**
 * Input to `latentModel`. The `kind` field selects CFA or SEM.
 *
 * `latentModel` 的输入，按 `kind` 字段选择 CFA 或 SEM。
 */
export type LatentInput = CfaInput | SemInput
export interface Moments {
  n: number
  mean: number[]
  cov: Matrix
  cuts: Matrix
}

export function checkParameters(k: number) {
  if (k * k > 2_000_000)
    throw new Error(
      tx(
        '待估参数过多，请减少组数、指标或路径后重试',
        'Too many parameters. Reduce the number of groups, indicators or paths',
      ),
    )
}

/**
 * Standardize continuous variables on a common scale to preserve cross-group equality constraints.
 *
 * 对各组的连续变量使用统一的标准化尺度，以保留组间相等约束。
 */
export function standardize(input: LatentInput) {
  const { groups, sizes, estimator } = input
  const p = groups[0].length
  const items = sizes.reduce((s, v) => s + v, 0)
  const outcomes = input.kind === 'sem' ? (input.nOrderedOutcomes ?? 0) : 0
  const ordinal = estimator === 'WLSMV' ? items + outcomes : 0
  if (
    !Number.isInteger(outcomes) ||
    outcomes < 0 ||
    (outcomes > 0 && estimator !== 'WLSMV') ||
    (estimator === 'WLSMV' && (!ordinal || ordinal > p || input.fiml)) ||
    (input.kind === 'sem' &&
      Array.from({ length: outcomes }, (_, i) => items + i).some(
        (i) => !input.paths.some(([to]) => to === i),
      ))
  )
    throw new Error(
      tx(
        '请核对 WLSMV 的有序指标、有序因变量列和整行删除设置',
        'Check the WLSMV indicators, ordered outcome columns and listwise deletion.',
      ),
    )
  // Each group needs at least one threshold per ordinal item and two moments per continuous variable.
  checkParameters((2 * p - ordinal) * groups.length)
  const center = Array<number>(p).fill(0),
    scale = Array<number>(p).fill(1)
  const data = groups.map((cols) => cols.slice())
  for (let i = ordinal; i < p; i++) {
    const result = standardizedGroups(groups.map((group) => group[i]))
    if (!result)
      throw new Error(tx('变量缺少变异或有效观测', 'Insufficient variation or valid observations'))
    center[i] = result.mean
    scale[i] = result.sd
    for (let g = 0; g < data.length; g++) data[g][i] = result.columns[g]
  }
  let pos = 0
  for (const size of sizes) {
    scale.push(scale[pos])
    center.push(0)
    pos += size
  }
  return { data, p, ordinal, center, scale, n: data.reduce((s, cols) => s + cols[0].length, 0) }
}
export type Data = ReturnType<typeof standardize>

export function moments(columns: Columns, idx: number[], rows: number[] | Uint32Array) {
  const n = rows.length
  const mean = idx.map((i) => {
    const x = columns[i]
    let s = 0
    for (const r of rows) s += x[r]
    return s / n
  })
  const cov = symmetric(idx.length, (i, j) => {
    const x = columns[idx[i]],
      y = columns[idx[j]]
    let s = 0
    for (const r of rows) s += (x[r] - mean[i]) * (y[r] - mean[j])
    return s / n
  })
  return { mean, cov, n }
}
