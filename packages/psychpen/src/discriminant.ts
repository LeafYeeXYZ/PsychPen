/**
 * Classify observations with linear or quadratic discriminant analysis and assess out-of-fold predictions.
 *
 * 用线性或二次判别分析预测类别，并评估折外预测表现。
 *
 * @module discriminant
 */

import { zeros } from './core/matrix.ts'
import { meanOffset, squareUnit } from './core/moments.ts'
import { reflect } from './core/qr.ts'
import { randomizeRows } from './core/randomize.ts'
import { tx } from './locale.ts'
import { choice, columns, groupCodes } from './validation.ts'

/**
 * Covariance, prior probabilities and stratified cross-validation settings.
 *
 * 协方差、先验概率和分层交叉验证设置。
 */
export interface DiscriminantOptions {
  /**
   * Pool within-group covariance estimates (`lda`, default) or estimate each group separately (`qda`).
   *
   * 合并组内协方差估计（默认 `lda`），或分组估计（`qda`）。
   */
  method?: 'lda' | 'qda'
  /**
   * Use each training set’s group proportions (default), equal probabilities or positive
   * probabilities summing to one in order of first appearance in the full sample.
   *
   * 采用各训练集的组别占比（默认）、等概率，或按全样本中各组首次出现的顺序传入总和为 1 的正概率。
   */
  prior?: 'empirical' | 'equal' | number[]
  /**
   * Use 2–20 folds, at most the smallest group size. Defaults to the smaller of five and that size.
   *
   * 折数为 2 至 20，不能超过最小组人数。默认取 5 与最小组人数中的较小值。
   */
  folds?: number
  /**
   * Integer for fold assignment, from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 分折所用随机种子，取 0 至 2,147,483,647 之间的整数，默认为 2026。
   */
  seed?: number
}

/**
 * Classification results in input row order, with groups in order of first appearance.
 *
 * 判别结果按输入行序排列，组别按首次出现的顺序排列。
 */
export interface DiscriminantPredictions {
  /**
   * Group with the highest posterior probability. The first group wins ties.
   *
   * 后验概率最高的组。并列时取排列最前的组。
   */
  predicted: string[]
  /**
   * Posterior probabilities, one row per observation and one column per group.
   *
   * 后验概率，每行一个观测，每列一个组。
   */
  probabilities: number[][]
  /**
   * Counts by observed group (rows) and predicted group (columns).
   *
   * 按实际组别（行）和预测组别（列）汇总的人数。
   */
  confusion: number[][]
  /**
   * Proportion correctly classified across all observations.
   *
   * 全部观测中分类正确的比例。
   */
  accuracy: number
}

/**
 * Full-sample estimates and separate training and cross-validation predictions.
 *
 * 全样本估计、训练样本预测和交叉验证预测。
 */
export interface DiscriminantResult {
  /**
   * Fitted covariance model.
   *
   * 拟合所用的判别模型。
   */
  method: 'lda' | 'qda'
  /**
   * Group labels in order of first appearance.
   *
   * 按首次出现顺序排列的组别标签。
   */
  levels: string[]
  /**
   * Full-sample counts by group.
   *
   * 全样本各组人数。
   */
  counts: number[]
  /**
   * Prior probabilities for the full-sample fit.
   *
   * 全样本拟合所用的组别先验概率。
   */
  priors: number[]
  /**
   * Predictor means with one row per group and one column per predictor.
   *
   * 预测变量均值，每行一组，每列一个预测变量。
   */
  means: number[][]
  /**
   * Number of stratified folds.
   *
   * 分层交叉验证的折数。
   */
  folds: number
  /**
   * One-based validation fold for each observation in input order.
   *
   * 各行所属验证折的编号，从 1 开始。
   */
  foldIds: number[]
  /**
   * Predictions on the data used for fitting.
   *
   * 在参与拟合的数据上得到的预测。
   */
  training: DiscriminantPredictions
  /**
   * Each observation predicted by a fit excluding its entire fold.
   *
   * 每行由排除该行所在折后拟合的模型预测。
   */
  validation: DiscriminantPredictions
}

function fixedPriors(prior: NonNullable<DiscriminantOptions['prior']>, k: number) {
  if (!Array.isArray(prior)) {
    choice(prior, ['empirical', 'equal'])
    return prior === 'equal' ? Array<number>(k).fill(1 / k) : undefined
  }
  let total = 0
  for (const p of prior) total += p > 0 && Number.isFinite(p) ? p : NaN
  if (prior.length !== k || !(Math.abs(total - 1) <= 1e-10))
    throw new RangeError(
      tx(
        '请为每组指定正的先验概率，合计为 1',
        'Provide one positive prior per group, summing to one.',
      ),
    )
  return prior.map((x) => x / total)
}

// With column-wise QR, Rᵀ is a lower factor of the scatter matrix. Avoid forming
// the cross-product and inverting a potentially ill-conditioned covariance matrix.
function covariance(residuals: Float64Array[], df: number, fold: number) {
  const scale = Math.sqrt(df)
  let logVolume = 0
  for (let j = 0; j < residuals.length; j++) {
    if (!reflect(residuals, j))
      throw new RangeError(
        fold
          ? tx(
              '第 {0} 折的训练集组内协方差矩阵奇异，请检查零方差或共线性',
              'The training covariance in fold {0} is singular. Check for zero variance or collinearity.',
              fold,
            )
          : tx(
              '组内协方差矩阵奇异，请检查零方差或共线性',
              'The within-group covariance is singular. Check for zero variance or collinearity.',
            ),
      )
    for (let i = 0; i <= j; i++) residuals[j][i] /= scale
    logVolume += Math.log(Math.abs(residuals[j][j]))
  }
  return { lower: residuals.map((column, j) => column.slice(0, j + 1)), logVolume }
}

function fit(
  data: number[][],
  rows: number[][],
  quadratic: boolean,
  fixed: number[] | undefined,
  fold: number,
) {
  const counts = rows.map((group) => group.length)
  const n = counts.reduce((a, b) => a + b)
  const priors = fixed ?? counts.map((count) => count / n)
  const origins = zeros(rows.length, data.length)
  const offsets = zeros(rows.length, data.length)
  const units: number[] = []
  const residuals = data.map((column, j) => {
    const values = new Float64Array(n)
    let start = 0
    const groups = rows.map((group) => {
      const segment = values.subarray(start, start + group.length)
      for (let i = 0; i < group.length; i++) segment[i] = column[group[i]]
      start += group.length
      return segment
    })
    // Choose units from training rows only. Separate origins retain small differences
    // between observations even when a predictor has a large baseline.
    const unit = squareUnit([values])
    units.push(unit)
    for (let i = 0; i < n; i++) values[i] /= unit
    for (const [g, segment] of groups.entries()) {
      const origin = (origins[g][j] = segment[0])
      const offset = (offsets[g][j] = meanOffset(segment))
      for (let i = 0; i < segment.length; i++) segment[i] = segment[i] - origin - offset
    }
    return { values, groups }
  })
  const pooled = quadratic
    ? undefined
    : covariance(
        residuals.map((col) => col.values),
        n - rows.length,
        fold,
      )
  const models = rows.map((_, g) => {
    const { lower, logVolume } =
      pooled ??
      covariance(
        residuals.map((col) => col.groups[g]),
        counts[g] - 1,
        fold,
      )
    return { lower, intercept: Math.log(priors[g]) - (quadratic ? logVolume : 0) }
  })
  const z = new Float64Array(data.length)
  function predict(i: number, probabilities: number[]) {
    let nearest = Infinity
    for (let g = 0; g < models.length; g++) {
      const { lower } = models[g]
      let distance = 0
      for (let j = 0; j < data.length; j++) {
        let d = data[j][i] / units[j] - origins[g][j] - offsets[g][j]
        for (let l = 0; l < j; l++) d -= lower[j][l] * z[l]
        z[j] = d / lower[j][j]
        distance += z[j] * z[j]
      }
      probabilities[g] = distance
      if (distance < nearest) nearest = distance
    }
    // A distant held-out case can make even unequal priors vanish when added
    // directly to the squared distances. Remove the common term first.
    let best = 0
    for (let g = 0; g < models.length; g++) {
      probabilities[g] = models[g].intercept - (probabilities[g] - nearest) / 2
      if (probabilities[g] > probabilities[best]) best = g
    }
    const max = probabilities[best]
    let total = 0
    for (let g = 0; g < models.length; g++) {
      probabilities[g] = Math.exp(probabilities[g] - max)
      total += probabilities[g]
    }
    if (!Number.isFinite(total))
      throw new RangeError(tx('预测值超出数值范围', 'Predictions exceed the numeric range.'))
    for (let g = 0; g < models.length; g++) probabilities[g] /= total
    return best
  }
  const means = origins.map((row, g) => row.map((x, j) => (x + offsets[g][j]) * units[j]))
  return { predict, priors, means }
}

/**
 * Fit a Gaussian discriminant rule and compare training and stratified out-of-fold predictions.
 * Each fold refits group means, sample covariances and empirical priors without its held-out rows.
 *
 * 拟合高斯判别模型，比较训练集预测与分层交叉验证的折外预测。
 * 每折均排除该折留出的观测，重新估计组均值、样本协方差和经验先验概率。
 *
 * @param data - 1–100 finite predictor columns. Each training set needs at least as many residual
 * degrees of freedom as predictors, overall for LDA or within every group for QDA.
 *
 * 1 至 100 列有限数值预测变量。各训练集的残差自由度均不得少于预测变量数，
 * 线性判别按总体计算，二次判别按各组分别计算。
 * @param groups - One nonblank label per observation, with 2–100 groups.
 *
 * 每条观测对应一个非空白组别标签，共 2 至 100 组。
 * @param options - Model, priors and fold assignment.
 *
 * 模型、先验概率与分折设置。
 * @returns The fitted method, group labels (`levels`), counts, priors and group means by predictor
 * for the full sample. `training` uses that fit. `validation` pools held-out predictions across
 * `folds` folds, with one-based `foldIds` in input order.
 *
 * 返回判别方法、全样本组别标签（`levels`）、各组人数、先验概率及各组预测变量均值。
 * `training` 为全样本拟合后的预测，`validation` 汇总各折的折外预测。
 * `folds` 为折数，`foldIds` 按输入行序给出从 1 开始的折号。
 * @throws For invalid inputs, insufficient training data, singular covariance or more than
 * 8,388,608 observations times the sum of predictor and group counts.
 *
 * 输入无效、训练样本不足、协方差矩阵奇异，或观测数乘以预测变量数与组数之和超过 8,388,608 时抛出错误。
 */
export function discriminantAnalysis(
  data: number[][],
  groups: string[],
  options: DiscriminantOptions = {},
): DiscriminantResult {
  const n = columns(data)
  const p = data.length
  const { method = 'lda', prior = 'empirical', seed = 2026 } = options
  choice(method, ['lda', 'qda'])
  if (groups.some((g) => typeof g !== 'string' || !g.trim()))
    throw new RangeError(tx('组别须为非空白文本', 'Use nonblank text for group labels.'))
  const labels = groupCodes(groups, n)
  const levels = labels.levels.map(String)
  const k = levels.length
  if (p > 100 || k > 100 || n * (p + k) > 8_388_608)
    throw new RangeError(
      tx(
        '预测变量或组别超过 100 个，或数据量过大',
        'More than 100 predictors or groups, or too many observations.',
      ),
    )
  const rows = levels.map(() => [] as number[])
  for (let i = 0; i < n; i++) rows[labels.codes[i]].push(i)
  const counts = rows.map((group) => group.length)
  const min = Math.min(...counts)
  const { folds = Math.min(5, min) } = options
  if (min < 2)
    throw new RangeError(tx('每组至少需要两条记录', 'Each group needs at least two observations.'))
  if (!Number.isInteger(folds) || folds < 2 || folds > Math.min(20, min))
    throw new RangeError(
      tx('折数须为 2 至 {0} 的整数', 'Use an integer fold count from 2 to {0}.', Math.min(20, min)),
    )
  const quadratic = method === 'qda'
  if (quadratic ? min - Math.ceil(min / folds) <= p : n - Math.ceil(n / folds) - k < p)
    throw new RangeError(
      quadratic
        ? tx(
            '每折训练集中各组人数须多于预测变量数',
            'Every training fold needs more observations per group than predictors.',
          )
        : tx(
            '每折训练集人数减去组数后须不小于预测变量数',
            'Every training fold needs at least as many observations as predictors plus groups.',
          ),
    )
  const fixed = fixedPriors(prior, k)
  const foldIds = randomizeRows(labels.codes, { kind: 'equal', groups: folds }, seed).values.map(
    Number,
  )
  const full = fit(data, rows, quadratic, fixed, 0)
  function evaluate(heldOut: boolean): DiscriminantPredictions {
    const probabilities = zeros(n, k)
    const predicted = Array<string>(n)
    const confusion = zeros(k)
    let correct = 0
    for (let fold = heldOut ? 1 : 0; fold <= (heldOut ? folds : 0); fold++) {
      const model = heldOut
        ? fit(
            data,
            rows.map((group) => group.filter((i) => foldIds[i] !== fold)),
            quadratic,
            fixed,
            fold,
          )
        : full
      for (let i = 0; i < n; i++) {
        if (heldOut && foldIds[i] !== fold) continue
        const g = model.predict(i, probabilities[i])
        predicted[i] = levels[g]
        confusion[labels.codes[i]][g]++
        if (labels.codes[i] === g) correct++
      }
    }
    return { probabilities, predicted, confusion, accuracy: correct / n }
  }
  return {
    method,
    levels,
    counts,
    priors: full.priors,
    means: full.means,
    folds,
    foldIds,
    training: evaluate(false),
    validation: evaluate(true),
  }
}
