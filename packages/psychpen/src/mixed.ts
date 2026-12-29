export * from './core/mixed/index.ts'

import { mixedModel } from './core/mixed/index.ts'
import { tx } from './locale.ts'
import { choice, columns, groupCodes, type Group } from './validation.ts'

export interface MixedOptions {
  /** Fixed-effect columns. The intercept is added automatically. */
  fixed?: number[][]
  /** Zero-based index of a fixed predictor with a correlated random slope. */
  randomSlope?: number
  /** Distinct integer observation times per subject for AR(1) residuals. */
  ar1Time?: number[]
  blocks?: number[]
  method?: 'REML' | 'ML'
  onProgress?: (message: string) => void
}

/** Random-intercept multilevel / longitudinal linear model. */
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
