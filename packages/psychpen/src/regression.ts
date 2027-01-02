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
import { squareUnit } from './core/moments.ts'
import {
  LinearRegressionSequential,
  LinearRegressionStandard,
  LinearRegressionStepwise,
} from './core/regression/linear.ts'
import { tx } from './locale.ts'
import { checkAlpha, choice, columns, vector, isMatrix } from './validation.ts'

/**
 * Fit a linear regression with an intercept.
 *
 * 拟合含截距的线性回归模型。
 *
 * @param x - One predictor vector or an array of predictor columns. Omit the intercept.
 *
 * 单个自变量向量，或由多个自变量列组成的数组。无需添加截距列。
 *
 * @param y - Outcome values in the same row order as `x`. With k predictors, supply at least k + 2 observations.
 *
 * 因变量值，行序与 `x` 一致。k 个自变量至少需要 k + 2 条观测。
 *
 * @returns A model with the intercept first in `coefficients`, followed by slopes in input order.
 * Use `calc` for predictions and `diagnostics` for HC3 standard errors and influence measures.
 *
 * 模型的 `coefficients` 先列截距，再按输入顺序列出各自变量的回归系数。
 * 用 `calc` 预测，用 `diagnostics` 查看 HC3 标准误和影响诊断。
 */
export function linearRegression(x: number[] | number[][], y: number[]) {
  const predictors = isMatrix(x) ? x : [x]
  columns([y, ...predictors], 2, predictors.length + 2)
  return new LinearRegressionStandard({ columns: predictors }, y)
}

/**
 * Fit nested regressions by adding one block of predictors at a time.
 *
 * 按顺序逐组加入自变量，拟合分层回归模型。
 *
 * @param blocks - Predictor blocks in entry order. Each block contains one or more columns.
 *
 * 按进入模型的顺序排列的自变量组，每组至少包含一列。
 *
 * @param y - Outcome values aligned with every predictor column.
 *
 * 因变量值，行序与各自变量列一致。
 *
 * @returns The cumulative fits in `models` and each block’s increase in R² in `r2Changes`.
 *
 * `models` 保存每一步的累积模型，`r2Changes` 给出各组自变量带来的 R² 增量。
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
 * Select predictors for a linear regression by p-value.
 *
 * 按 p 值筛选线性回归的自变量。
 *
 * @param predictors - One column per candidate predictor, without an intercept.
 *
 * 每个候选自变量一列，无需添加截距列。
 *
 * @param y - Outcome values in the same row order as the predictors.
 *
 * 因变量值，行序与自变量一致。
 *
 * @param method - Bidirectional selection (`'both'`, default), forward selection or backward elimination.
 *
 * 双向筛选（`'both'`，默认）、前向选择（`'forward'`）或后向剔除（`'backward'`）。
 *
 * @param threshold - Add predictors below this p-value and remove those above it. Defaults to .05.
 *
 * p 值低于阈值时纳入，高于阈值时剔除。阈值默认为 .05。
 *
 * @returns A model with zero-based column indices in `selectedVariables`. Pass all original predictors
 * to `calc` in their original order, even if some were excluded.
 *
 * 模型的 `selectedVariables` 列出入选自变量的列索引，从 0 开始。
 * 用 `calc` 预测时仍须按原顺序传入全部自变量，包括未入选的自变量。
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
 *
 * 用 Johnson–Neyman 法求简单斜率双侧检验在 α = .05 时的临界点。
 *
 * @param model - Regression with centered X, centered W and their interaction in consecutive columns.
 *
 * 含中心化的 X、中心化的 W 和两者交互项的回归模型，这三列须依次相邻。
 *
 * @param data - Original moderator values before centering.
 *
 * 调节变量 W 中心化前的原始值。
 *
 * @param index - Zero-based column index of centered X, excluding the intercept.
 *
 * 中心化的 X 所在的自变量列索引，从 0 开始，不计截距。
 *
 * @returns Intervals in `sections` cover the observed range of W. The `borders` may extend beyond it.
 * Returns `undefined` for a perfect fit, constant W or nonfinite equation coefficients.
 *
 * `sections` 仅覆盖 W 的观测范围，`borders` 可超出该范围。
 * 模型完全拟合、W 为常量或方程系数不是有限数时，返回 `undefined`。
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
  const terms = [
    interaction ** 2 - critical * cov[j][j] * scale ** 2,
    2 * (x * interaction - critical * cov[index][j] * scale),
    x ** 2 - critical * cov[index][index],
  ]
  if (!(model.SSe > 0) || !(scale > 0) || !terms.every(Number.isFinite)) return undefined
  // The discriminant scales with the fourth power of the outcome unit.
  const unit = squareUnit([terms])
  const [a, b, c] = terms.map((v) => v / unit)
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
 * Estimate the interaction and simple slopes using a pre-coded moderator.
 *
 * 用已编码的调节变量估计交互效应和简单斜率。
 *
 * @param predictor - Focal predictor X. The model centers it at its mean.
 *
 * 待分析的自变量 X，模型会将其按均值中心化。
 *
 * @param moderator - One row per observation, containing a centered value or dummy variables.
 *
 * 每条观测一行，填入中心化后的调节变量值或一组哑变量值。
 *
 * @param outcome - Outcome values in the same observation order as X.
 *
 * 因变量值，观测顺序与 X 一致。
 *
 * @param adjustment - One column per covariate, or an empty array for no adjustment.
 *
 * 每个协变量一列，无协变量时传入空数组。
 *
 * @param probes - One row per probe, using the same centering or dummy coding as `moderator`.
 *
 * 每个探查点一行，中心化方式或哑变量编码与 `moderator` 一致。
 *
 * @returns The fitted model and simple slopes in probe order. Each slope includes a 95% confidence
 * interval and predictions at the mean of X and one SD either side, holding covariates at their means.
 *
 * 返回拟合模型和按探查点顺序排列的简单斜率。每个斜率附有 95% 置信区间和三个预测值。
 * 预测时协变量取均值，X 依次取均值减一个标准差、均值和均值加一个标准差。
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
 * Test whether the slope of Y on X varies with W.
 *
 * 检验 X 对 Y 的回归斜率是否随 W 变化。
 *
 * @param x - Focal predictor values, one per observation.
 *
 * 自变量 X 的取值，每条观测一个。
 *
 * @param w - Moderator values aligned with X. A categorical moderator may have up to 30 levels.
 *
 * 调节变量 W 的取值，行序与 X 一致。分类调节变量最多支持 30 个水平。
 *
 * @param y - Outcome values in the same row order as X.
 *
 * 因变量 Y 的取值，行序与 X 一致。
 *
 * @param options - Covariates, probe values for continuous W or the reference group for categorical W.
 *
 * 协变量、连续调节变量的探查点或分类调节变量的参照组。
 *
 * @returns Simple slopes at the requested points or for each group. For continuous W,
 * `regions` gives Johnson–Neyman results when defined.
 *
 * 返回各探查点或各组的简单斜率。W 连续且可求显著区间时，`regions` 给出 Johnson–Neyman 法的结果。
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
