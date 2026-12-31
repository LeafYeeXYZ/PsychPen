/**
 * Fit linear regression and trend models, select predictors and probe moderation effects.
 *
 * 拟合线性回归和趋势模型，筛选自变量并分析调节效应。
 *
 * @module regression
 */

export {
  LinearRegressionSequential,
  LinearRegressionStepwise,
  LinearRegressionStandard,
  LinearRegressionOne,
} from './core/regression/linear.ts'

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
 * Fit a linear regression with one column per predictor in the same row order as `y`.
 * With k predictors, supply at least k + 2 observations.
 * `coefficients` lists the intercept first, then the slopes in input order.
 * Use `calc` for predictions and `diagnostics` for HC3 standard errors and influence measures.
 *
 * 拟合线性回归。每个自变量传入一列数据，行序与 `y` 一致。k 个自变量至少需要 k + 2 条观测。
 * `coefficients` 的第一项是截距，之后是按输入顺序排列的各自变量的回归系数。
 * 用 `calc` 预测，用 `diagnostics` 查看 HC3 标准误和影响诊断。
 */
export function linearRegression(x: number[] | number[][], y: number[]) {
  const predictors = isMatrix(x) ? x : [x]
  columns([y, ...predictors], 2, predictors.length + 2)
  return new LinearRegressionStandard({ columns: predictors }, y)
}

/**
 * Add one block of predictors at a time. Each block contains one or more columns.
 * `models` and `r2Changes` give the fitted model and increase in R² at each step.
 *
 * 分层回归按顺序逐组加入自变量，每组至少包含一列。
 * `models` 保存每一步的模型，`r2Changes` 给出相应的 R² 增量。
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

/**
 * Select predictors by p-value (default threshold .05). Selection is bidirectional (`'both'`)
 * by default. Choose `'forward'` for addition only or `'backward'` for removal only.
 * `selectedVariables` lists the zero-based indices of the retained columns.
 * For prediction, pass all original predictors to `calc` in their original order.
 *
 * 按 p 值筛选自变量，阈值默认为 .05。默认双向筛选（`'both'`），
 * 也可前向选择（`'forward'`）或后向剔除（`'backward'`）。
 * `selectedVariables` 列出入选自变量的列索引，从 0 开始。
 * 用 `calc` 预测时仍须按原顺序传入全部自变量。
 */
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

/**
 * Find Johnson–Neyman boundaries for two-sided simple slope tests at α = .05.
 * Supply the original moderator values in `data`. Starting at zero-based predictor `index`,
 * the model must include centered X, centered W and their interaction in that order.
 * `sections` covers the observed range of W. `borders` can extend beyond it.
 *
 * 用 Johnson–Neyman 法求简单斜率双侧检验在 α = .05 时的临界点。`data` 传入调节变量 W 的原始值。
 * 自变量索引从 0 开始，模型从 `index` 处起须依次包含中心化的 X、中心化的 W 和两者的交互项。
 * `sections` 限于 W 的观测范围，`borders` 可以超出该范围。
 */
export function regionsOfSignificance(
  model: LinearRegressionStandard,
  data: number[],
  index: number,
) {
  // Solve B(W)² − t² Var(B(W)) = 0 on a centered, scaled W axis. Recover the root of
  // smaller magnitude from the product of the roots to avoid cancellation.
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
 * Estimate the interaction and simple slopes at `probes`. Supply one column per covariate in
 * `adjustment` and one row per observation in `moderator`. Use the same centering or dummy coding
 * for the moderator and the probes.
 *
 * 估计交互效应和各探查点（`probes`）的简单斜率。`adjustment` 中每个协变量占一列，
 * `moderator` 中每条观测占一行。调节变量与探查点须采用相同的中心化方式或哑变量编码。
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
 * Test whether the slope of Y on X varies with W. For continuous W, `points` sets the values
 * at which to estimate simple slopes and `regions` gives Johnson–Neyman results when defined.
 * Set `categorical: true` for a slope per group (up to 30 groups).
 *
 * 检验 X 对 Y 的回归斜率是否随 W 变化。W 连续时，用 `points` 指定简单斜率的探查点。
 * 可计算时，`regions` 给出 Johnson–Neyman 显著区间。
 * W 为分类变量时，设 `categorical: true` 分组估计简单斜率，最多支持 30 组。
 */
export function moderation(
  x: number[],
  w: number[],
  y: number[],
  options: {
    /**
     * One column per covariate in the same observation order as X.
     *
     * 每个协变量一列，观测顺序与 X 一致。
     */
    controls?: number[][]
    /**
     * Probe values for continuous W. Defaults to the mean and one sample SD on either side.
     *
     * 连续调节变量 W 的探查点，默认为均值及其上下各一个样本标准差处。
     */
    points?: number[]
    /**
     * Treat W as a grouping variable. By default W is continuous.
     *
     * 将 W 视为分组变量。默认按连续变量处理。
     */
    categorical?: boolean
    /**
     * Reference level for categorical W. Defaults to the smallest observed value.
     *
     * 分类调节变量 W 的参照水平，默认为最小观测值。
     */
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

export { fitTrend, type Trend } from './core/regression/trend.ts'
