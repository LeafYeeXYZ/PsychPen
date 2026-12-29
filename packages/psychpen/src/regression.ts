export * from './core/regression/linear.ts'

import { mean, std } from './core/base.ts'
import { p2t, t2p } from './core/distribution/index.ts'
import {
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
} from './core/regression/linear.ts'
import { tx } from './locale.ts'
import { checkAlpha, choice, columns, vector, isMatrix } from './validation.ts'

/**
 * Fit an intercept and one predictor vector or several predictor columns.
 * 拟合含截距的线性模型，可传入单个预测变量向量或多列预测变量。
 */
export function linearRegression(x: number[] | number[][], y: number[]) {
  const predictors = isMatrix(x) ? x : [x]
  columns([y, ...predictors], 2, predictors.length + 2)
  return new LinearRegressionStandard({ columns: predictors }, y)
}

/**
 * Enter blocks in order, adding all predictor columns in each block together.
 * 按顺序引入各区块，同一区块的预测变量列同时进入模型。
 */
export function hierarchicalRegression(blocks: number[][][], y: number[]) {
  const predictors = blocks.flat()
  columns([y, ...predictors], 2, predictors.length + 2)
  return new LinearRegressionSequential(
    { columns: predictors },
    y,
    blocks.map((block) => block.length),
  )
}

export function stepwiseRegression(
  predictors: number[][],
  y: number[],
  method: 'forward' | 'backward' | 'both' = 'both',
  threshold = 0.05,
) {
  checkAlpha(threshold)
  choice(method, ['forward', 'backward', 'both'])
  columns([y, ...predictors], 2, predictors.length + 2)
  return new LinearRegressionStepwise({ columns: predictors }, y, method, threshold)
}

const limits = (data: number[]) => [
  data.reduce((a, b) => Math.min(a, b), Infinity),
  data.reduce((a, b) => Math.max(a, b), -Infinity),
]

// Solve B(W)² − t² Var(B(W)) = 0 on a centered, scaled W axis. Recover the root of
// smaller magnitude from the product of the roots to avoid cancellation.
export function regionsOfSignificance(
  model: LinearRegressionStandard,
  data: number[],
  index: number,
) {
  const avg = mean(data),
    [low, high] = limits(data)
  const scale = Math.max(avg - low, high - avg)
  const cov = model.slopeCovariance,
    j = index + 2
  const x = model.coefficients[index + 1],
    interaction = model.coefficients[j + 1] * scale
  const critical = p2t(0.05, model.dfE) ** 2
  const a = interaction ** 2 - critical * cov[j][j] * scale ** 2
  const b = 2 * (x * interaction - critical * cov[index][j] * scale)
  const c = x ** 2 - critical * cov[index][index]
  if (!(model.SSe > 0) || !(scale > 0) || ![a, b, c].every(Number.isFinite)) return undefined
  const roots: number[] = []
  if (a === 0) {
    if (b !== 0) roots.push(-c / b)
  } else {
    const delta = b * b - 4 * a * c
    if (delta === 0) roots.push(-b / (2 * a))
    if (delta > 0) {
      const q = -0.5 * (b + (b >= 0 ? 1 : -1) * Math.sqrt(delta))
      roots.push(q / a, c / q)
    }
  }
  const borders = roots
    .map((r) => avg + r * scale)
    .filter(Number.isFinite)
    .toSorted((p, q) => p - q)
  const cuts = [low, ...new Set(borders.filter((r) => r > low && r < high)), high]
  const sections = cuts.slice(1).map((end, i) => {
    const start = cuts[i],
      m = (start - avg + (end - avg)) / (2 * scale)
    const significant = (a * m + b) * m + c > 0
    return { start, end, significant, slope: x + interaction * m }
  })
  return { borders, sections, low, high }
}

const design = (covariates: number[], a: number, b: number[]) => [
  ...covariates,
  a,
  ...b,
  ...b.map((v) => v * a),
]

/**
 * Fit the interaction using centered or dummy-coded moderator rows. Use the same coding for probes.
 * 用中心化或哑变量编码的调节变量拟合交互项，每行对应一次观测。探查点须采用相同编码。
 */
export function moderationFit(
  predictor: number[],
  moderator: number[][],
  outcome: number[],
  adjustment: number[][],
  probes: number[][],
) {
  const center = mean(predictor),
    spread = std(predictor)
  const xc = predictor.map((v) => v - center)
  const k = moderator[0].length
  const terms = moderator[0].map((_, j) => moderator.map((row) => row[j]))
  const interactions = terms.map((column) => column.map((v, i) => v * xc[i]))
  const fit = new LinearRegressionSequential(
    { columns: [...adjustment, xc, ...terms, ...interactions] },
    outcome,
    [...(adjustment.length ? [adjustment.length] : []), k + 1, k],
  )
  const model = fit.model
  const critical = p2t(0.05, model.dfE)
  const means = adjustment.map((v) => mean(v))
  const slopes = probes.map((values) => {
    // Simple-slope variance must include the covariance between the X and interaction coefficients.
    const contrast = design(
      adjustment.map(() => 0),
      1,
      values,
    ).map((v, j) => (j > adjustment.length && j <= adjustment.length + k ? 0 : v))
    const b = contrast.reduce((sum, v, j) => sum + v * model.coefficients[j + 1], 0)
    const variance = model.slopeCovariance.reduce(
      (sum, row, i) => sum + contrast[i] * row.reduce((s, v, j) => s + v * contrast[j], 0),
      0,
    )
    const se = variance > 0 ? Math.sqrt(variance) : NaN
    const t = b / se
    const p = Number.isFinite(t) ? t2p(t, model.dfE) : NaN
    const predictions = [-spread, 0, spread].map((v) => model.calc(design(means, v, values)))
    return { b, se, t, p, low: b - critical * se, high: b + critical * se, predictions }
  })
  return { fit, slopes, center, spread }
}

/**
 * Fit X, W and X × W with optional control columns. W may be continuous or categorical.
 * 拟合含 X、W 和交互项 X × W 的回归模型，可加入控制变量列。W 可为连续变量或分类变量。
 */
export function moderation(
  x: number[],
  w: number[],
  y: number[],
  options: {
    controls?: number[][]
    points?: number[]
    categorical?: boolean
    reference?: number
  } = {},
) {
  const controls = options.controls ?? []
  columns([x, w, y, ...controls], 3, controls.length + 5)
  const avg = mean(w),
    sd = std(w, true, avg)
  if (!(sd > 0)) throw new RangeError(tx('调节变量没有变异', 'The moderator has no variation.'))
  const levels = options.categorical ? [...new Set(w)].toSorted((a, b) => a - b) : []
  if (levels.length > 30)
    throw new RangeError(tx('调节变量最多 30 组', 'At most 30 moderator levels are supported'))
  const reference = options.reference ?? levels[0]
  if (levels.length && !levels.includes(reference))
    throw new RangeError(tx('无此参照组', 'Unknown reference group'))
  const terms = levels.filter((level) => level !== reference)
  const points = levels.length ? levels : (options.points ?? [avg - sd, avg, avg + sd])
  vector(points)
  const encode = (v: number) => (levels.length ? terms.map((t) => Number(t === v)) : [v - avg])
  const { fit, slopes, center, spread } = moderationFit(
    x,
    w.map(encode),
    y,
    controls,
    points.map(encode),
  )
  return {
    fit,
    center,
    spread,
    reference,
    slopes: slopes.map((s, i) => ({ ...s, at: points[i] })),
    regions: levels.length ? undefined : regionsOfSignificance(fit.model, w, controls.length),
  }
}

export * from './core/regression/trend.ts'
