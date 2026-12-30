export * from './core/mixed/index.ts'

import { mixedModel } from './core/mixed/index.ts'
import { tx } from './locale.ts'
import { choice, columns, groupCodes, type Group } from './validation.ts'

export interface MixedOptions {
  /** Fixed-effect columns. The model adds the intercept. 固定效应列。模型自动添加截距。 */
  fixed?: number[][]
  /**
   * Zero-based index in `fixed` for the random slope correlated with the random intercept.
   * 在 `fixed` 中指定随机斜率对应的列，索引从 0 开始。随机斜率与随机截距允许相关。
   */
  randomSlope?: number
  /**
   * AR(1) residuals require distinct integer times within each subject.
   * 采用 AR(1) 残差结构时，每名被试的观测时点须为互不重复的整数。
   */
  ar1Time?: number[]
  blocks?: number[]
  method?: 'REML' | 'ML'
  onProgress?: (message: string) => void
}

/**
 * Fit a linear mixed model with a random intercept for each group. Supply one group ID per
 * observation and at least three groups. `icc` is the fraction of variance between groups
 * in the model without predictors.
 *
 * 拟合线性混合模型，允许各组的截距随机变化。每条观测对应一个组别，至少要有三组。
 * `icc` 表示在不含预测变量的模型中，组间方差占总方差的比例。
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
