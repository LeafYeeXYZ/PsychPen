/**
 * Fit linear mixed models with random intercepts, optional random slopes and correlated residuals.
 *
 * 拟合带随机截距的线性混合模型，可加入随机斜率和残差相关结构。
 *
 * @module mixed
 */

export { mixedModel, type MixedInput } from './core/mixed/index.ts'

import { mixedModel } from './core/mixed/index.ts'
import { tx } from './locale.ts'
import { choice, columns, groupCodes, type Group } from './validation.ts'

/**
 * Fixed effects, covariance structure and estimation for a linear mixed model.
 *
 * 线性混合模型的固定效应、协方差结构和估计方法。
 */
export interface MixedOptions {
  /**
   * Fixed-effect columns. The model adds the intercept.
   *
   * 固定效应列。模型自动添加截距。
   */
  fixed?: number[][]
  /**
   * Zero-based index in `fixed` for a random slope allowed to correlate with the random intercept.
   *
   * 随机斜率对应的列在 `fixed` 中的索引，从 0 开始。随机斜率与随机截距允许相关。
   */
  randomSlope?: number
  /**
   * Integer times for AR(1) residuals. Use distinct times within each subject.
   * At least one subject needs three or more observations.
   *
   * 指定整数时点以拟合 AR(1) 残差结构。每名被试的时点须互不重复，且至少一人有三个或更多时点。
   */
  ar1Time?: number[]
  /**
   * One integer block ID per fixed-effect column. Columns with the same ID are tested jointly.
   * By default each column has its own block.
   *
   * 每列固定效应提供一个整数区块编号。同一区块的列联合检验，默认每列单独检验。
   */
  blocks?: number[]
  /**
   * Estimate variance components by restricted maximum likelihood (default) or maximum likelihood.
   *
   * 用限制最大似然法（默认）或最大似然法估计方差成分。
   */
  method?: 'REML' | 'ML'
  /**
   * Receive a message at each fitting stage.
   *
   * 在各拟合阶段接收进度提示。
   */
  onProgress?: (message: string) => void
}

/**
 * Fit a linear mixed model with a random intercept for each group. Supply one group ID per
 * observation and at least three groups. Read fixed effects in `fixed` and variance components
 * in `components`. `icc` is the fraction of variance between groups in the model without predictors.
 *
 * 拟合线性混合模型，允许各组的截距随机变化。每条观测对应一个组别，至少要有三组。
 * `fixed` 给出固定效应，`components` 给出方差成分。`icc` 表示在不含预测变量的模型中，组间方差占总方差的比例。
 */
export function linearMixedModel(y: number[], group: Group[], options: MixedOptions = {}) {
  const {
    fixed = [],
    randomSlope,
    ar1Time,
    blocks = fixed.map((_, i) => i),
    method = 'REML',
    onProgress,
  } = options
  choice(method, ['REML', 'ML'])
  const n = columns([y, ...fixed, ...(ar1Time ? [ar1Time] : [])], 1, fixed.length + 3)
  const { codes, levels } = groupCodes(group, n)
  if (levels.length < 3 || levels.length + 1 >= n)
    throw new RangeError(
      tx('至少需要三组和组内重复记录', 'Provide at least three groups with repeated observations'),
    )
  if (blocks.length !== fixed.length || blocks.some((v) => !Number.isSafeInteger(v)))
    throw new RangeError(
      tx('每项固定效应须有区块编号', 'Supply an integer block ID for each fixed effect'),
    )
  if (randomSlope !== undefined && (!Number.isInteger(randomSlope) || !fixed[randomSlope]))
    throw new RangeError(
      tx('随机斜率须对应固定效应', 'Choose a fixed predictor for the random slope'),
    )
  if (randomSlope !== undefined) withinVariation(fixed[randomSlope], codes, levels.length)
  if (ar1Time) {
    const times = levels.map(() => new Set<number>())
    ar1Time.forEach((t, i) => {
      const set = times[codes[i]]
      if (!Number.isSafeInteger(t) || set.has(t))
        throw new RangeError(
          tx('个体内的时间须为不同的整数', 'Each subject needs distinct integer times'),
        )
      set.add(t)
    })
    if (!times.some((t) => t.size >= 3))
      throw new RangeError(
        tx('至少一人须有三个时点', 'At least one subject needs three time points'),
      )
  }
  const result = mixedModel(
    {
      outcome: new Float64Array(y),
      ids: new Uint32Array(codes),
      fixed: fixed.map((v) => new Float64Array(v)),
      blocks,
      method,
      slope: randomSlope === undefined ? undefined : new Float64Array(fixed[randomSlope]),
      time: ar1Time && new Float64Array(ar1Time),
    },
    onProgress,
  )
  const [logLikelihood, aic, bic, extreme, maxResidual, unreliable] = result.fit
  const [interceptVariance, residualVariance, slopeVariance, covariance, correlation, ar1] =
    result.components
  return {
    n,
    groups: levels.length,
    method,
    icc: result.baseline[2],
    fit: { logLikelihood, aic, bic, extreme, maxResidual, unreliable: Boolean(unreliable) },
    components: {
      interceptVariance,
      residualVariance,
      slopeVariance,
      covariance,
      correlation,
      ar1,
    },
    fixed: result.fixed.map(([estimate, se, df, t, p, low, high]) => ({
      estimate,
      se,
      df,
      t,
      p,
      ci: [low, high] as [number, number],
    })),
    tests: result.tests.map(([df1, df2, f, p], i) => ({
      block: [...new Set(blocks)][i],
      df1,
      df2,
      f,
      p,
    })),
  }
}

/**
 * Require variation in the random-slope predictor within at least three groups
 * and more than twice as many observations as groups.
 * Supply one group ID per observation and the number of distinct groups as `count`.
 *
 * 检查随机斜率对应的预测变量在至少三个组内有变异，且观测总数大于组数的两倍。
 * 每条观测提供一个组别编号，`count` 为组数。
 */
export function withinVariation(values: number[] | Float64Array, ids: number[], count: number) {
  const first = new Map<number, number>()
  const varying = new Set<number>()
  values.forEach((value, i) => {
    if (first.has(ids[i]) && first.get(ids[i]) !== value) varying.add(ids[i])
    else first.set(ids[i], value)
  })
  if (!varying.size)
    throw new Error(
      tx(
        '所选一层变量或时间在所有 ID 内均无变异',
        'No within-ID variation in the selected level-1 variable or time.',
      ),
    )
  if (varying.size < 3 || values.length <= 2 * count)
    throw new Error(
      tx(
        '随机斜率需至少三个 ID 有组内变异，且观测总数需超过 ID 数的两倍',
        'The random slope needs within-ID variation for at least three IDs and more than twice as many observations as IDs.',
      ),
    )
}
