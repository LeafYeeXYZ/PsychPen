import { tx } from '../../locale.ts'
import { checkAlpha } from '../../validation.ts'
import { sp } from '../base.ts'
import { checkSumOfSquares, isNegligibleSS, RELATIVE_TOLERANCE } from '../center.ts'
import { f2p, p2t, t2p } from '../distribution/index.ts'
import { acceleratedGram } from '../matrix.ts'
import { columnStats, centeredProduct } from '../moments.ts'

function dot(a: number[], b: number[]) {
  return sp(a, b, [0, 0])
}

function regressionStats(values: number[]) {
  const stats = columnStats(values)
  checkSumOfSquares(stats.squares, [values])
  return stats
}

interface Design {
  scaled: number[][]
  response: number[]
  gram?: Float64Array
}

class Subset {
  readonly columns: number[][]
  readonly indices: number[]
  readonly parent: RegressionData
  readonly design: () => Design

  constructor(
    parent: RegressionData,
    columns: number[][],
    indices: number[],
    design: () => Design,
  ) {
    this.parent = parent
    this.columns = indices.map((j) => columns[j])
    this.indices = indices
    this.design = design
  }
}

function inverseGram(columns: number[][], gram?: Float64Array, indices?: number[]) {
  const n = columns.length
  const rows = Array.from({ length: n }, () => Array<number>(2 * n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      const a = indices ? indices[i] : i
      const b = indices ? indices[j] : j
      const offset = a >= b ? (a * (a + 1)) / 2 + b : (b * (b + 1)) / 2 + a
      rows[i][j] = rows[j][i] = gram?.[offset] ?? dot(columns[i], columns[j])
    }
    rows[i][i + n] = 1
  }
  for (let i = 0; i < n; i++) {
    let pivot = i
    for (let j = i + 1; j < n; j++) {
      if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j
    }
    const divisor = rows[pivot][i]
    if (Math.abs(divisor) < 1e-10)
      throw new Error(
        tx('无法求逆，请检查自变量共线性', 'Singular matrix. Check for collinear predictors'),
      )
    if (pivot !== i) [rows[i], rows[pivot]] = [rows[pivot], rows[i]]
    const current = rows[i]
    for (let k = 0; k < current.length; k++) current[k] /= divisor
    for (let j = 0; j < n; j++) {
      if (j === i) continue
      const row = rows[j]
      const factor = row[i]
      for (let k = 0; k < row.length; k++) row[k] -= factor * current[k]
    }
  }
  return rows.map((row) => row.slice(n))
}

// A relative tolerance distinguishes roundoff between nested fits from small-scale effects.
function explained(before: number, after: number) {
  const difference = before - after
  const tolerance = RELATIVE_TOLERANCE * Math.max(before, after)
  if (Math.abs(difference) <= tolerance) return 0
  if (difference < 0)
    throw new Error(
      tx(
        '回归计算精度不足，请检查自变量共线性',
        'Insufficient numerical precision. Check for collinear predictors',
      ),
    )
  return difference
}

// Summing squared residuals directly avoids cancellation in near-perfect fits.
function simpleFit(x: number[], y: number[], dx: number, dy: number, squares: number) {
  const cross = centeredProduct(x, y, x[0], y[0], dx, dy)
  let error = 0
  const slope = cross / squares
  for (let start = 0; start < x.length; start += 128) {
    const end = Math.min(start + 128, x.length)
    let ss = 0
    for (let i = start; i < end; i++) ss += (y[i] - y[0] - dy - slope * (x[i] - x[0] - dx)) ** 2
    error += ss
  }
  return { slope, error }
}

/**
 * Pass observations as rows or use `columns` to supply one array per predictor.
 *
 * 按行传入观测数据，或用 `columns` 为每个自变量传入一列数据。
 *
 * @inline
 */
type Predictors =
  | number[][]
  | {
      /**
       * One array per predictor, in the same observation order as the outcome.
       *
       * 每个自变量一列，观测顺序与因变量一致。
       */
      columns: number[][]
    }

abstract class RegressionData {
  #iv: Predictors
  #dv: number[]
  protected readonly n: number
  protected readonly k: number
  readonly #ivOrigins: number[]
  readonly #ivOffsets: number[]
  readonly #squares: number[]
  protected readonly dvOffset: number
  /**
   * Total sum of squares of the outcome.
   *
   * 因变量的总平方和。
   */
  readonly SSt: number
  /**
   * Mean of the outcome.
   *
   * 因变量的均值。
   */
  readonly dvMean: number
  /**
   * Sample standard deviation of the outcome.
   *
   * 因变量的样本标准差。
   */
  readonly dvStd: number
  /**
   * Predictor means in input order.
   *
   * 按输入顺序排列的各自变量均值。
   */
  readonly ivMeans: number[]
  /**
   * Sample standard deviations of the predictors in input order.
   *
   * 按输入顺序排列的各自变量样本标准差。
   */
  readonly ivStds: number[]

  constructor(iv: Predictors, dv: number[]) {
    this.n = dv.length
    const byRow = Array.isArray(iv)
    this.k = byRow ? (iv[0]?.length ?? 0) : iv.columns.length
    if (byRow ? iv.length !== this.n : iv.columns.some((col) => col.length !== this.n))
      throw new TypeError(
        tx(
          '自变量与因变量的样本量须相同',
          'Predictors and outcome need the same number of observations',
        ),
      )
    if (!this.k) throw new TypeError(tx('至少需要一个自变量', 'Choose at least one predictor'))
    if (byRow && iv.some((row) => row.length !== this.k))
      throw new TypeError(
        tx('每行的自变量数须相同', 'Every row must contain the same number of predictors'),
      )
    if (this.n <= this.k + 1)
      throw new TypeError(
        tx(
          '有效样本量不足，回归模型没有残差自由度',
          'Too few complete cases for residual degrees of freedom',
        ),
      )
    this.#dv = dv
    if (iv instanceof Subset) {
      // Never retain the working matrix or parent model in the public model list.
      this.#iv = { columns: iv.columns }
      const { parent, indices } = iv
      this.dvMean = parent.dvMean
      this.dvStd = parent.dvStd
      this.dvOffset = parent.dvOffset
      this.SSt = parent.SSt
      this.ivMeans = indices.map((j) => parent.ivMeans[j])
      this.ivStds = indices.map((j) => parent.ivStds[j])
      this.#ivOrigins = indices.map((j) => parent.#ivOrigins[j])
      this.#ivOffsets = indices.map((j) => parent.#ivOffsets[j])
      this.#squares = indices.map((j) => parent.#squares[j])
      return
    }
    this.#iv = iv
    const outcome = regressionStats(dv)
    this.dvMean = outcome.mean
    this.dvStd = outcome.std
    this.dvOffset = outcome.offset
    this.SSt = outcome.squares
    const predictors = byRow
      ? iv[0].map((_, i) => regressionStats(iv.map((row) => row[i])))
      : iv.columns.map(regressionStats)
    this.#squares = predictors.map((p) => p.squares)
    this.ivMeans = predictors.map((p) => p.mean)
    this.ivStds = predictors.map((p) => p.std)
    this.#ivOrigins = byRow ? [...iv[0]] : iv.columns.map((col) => col[0])
    this.#ivOffsets = predictors.map((p) => p.offset)
  }

  /**
   * Original predictor values, one row per observation.
   *
   * 自变量的原始取值，每行对应一条观测。
   */
  get iv(): number[][] {
    // Defer transposing column input until a caller needs observation-level data.
    if (!Array.isArray(this.#iv)) {
      const { columns } = this.#iv
      this.#iv = this.#dv.map((_, i) => columns.map((col) => col[i]))
    }
    return this.#iv
  }

  /**
   * Observed outcomes in the same order as the rows of `iv`.
   *
   * 因变量的观测值，顺序与 `iv` 的行一致。
   */
  get dv() {
    return this.#dv
  }

  protected prepare(raw?: number[][]): Design {
    // Centering prevents large predictor offsets from making columns nearly parallel to the intercept.
    const scaled = this.ivStds.map((scale, j) => {
      const col = Array<number>(this.n)
      const source = raw?.[j]
      for (let i = 0; i < this.n; i++) {
        col[i] = this.centeredPredictor(source ? source[i] : this.iv[i][j], j) / scale
      }
      return col
    })
    const response = Array<number>(this.n)
    for (let i = 0; i < this.n; i++) response[i] = this.dv[i] - this.dv[0] - this.dvOffset
    const gram = this.k >= 9 ? acceleratedGram([...scaled, response]) : undefined
    return { scaled, response, gram }
  }

  // Share one standardized design across nested fits. Avoid quadratic setup for wide selection jobs.
  protected subsets(columns?: number[][]) {
    if (this.k > 128 || this.k * this.n < 10000 || this.k * this.n > 8_388_608) return
    const raw = columns ?? this.iv[0].map((_, j) => this.iv.map((row) => row[j]))
    let shared: Design | undefined
    const design = () => (shared ??= this.prepare(raw))
    return (indices: number[]) => new Subset(this, raw, indices, design)
  }

  protected simpleFit(x: number[]) {
    return simpleFit(x, this.dv, this.#ivOffsets[0], this.dvOffset, this.#squares[0])
  }

  protected centeredPredictor(x: number, j: number) {
    return x - this.#ivOrigins[j] - this.#ivOffsets[j]
  }

  protected predictCentered(x: number[], coefficients: number[], selected?: number[]) {
    if (x.length !== this.k)
      throw new TypeError(
        tx(
          '预测时的自变量数须与建模时相同',
          'Use the same number of predictors as in the fitted model',
        ),
      )
    let prediction = 0
    for (let i = 1; i < coefficients.length; i++) {
      const j = selected ? selected[i - 1] : i - 1
      prediction += coefficients[i] * this.centeredPredictor(x[j], j)
    }
    return prediction
  }
}

/**
 * Fit nested linear models by adding predictor blocks in order.
 *
 * 按指定顺序逐块加入自变量，拟合嵌套线性回归模型。
 */
export class LinearRegressionSequential extends RegressionData {
  /**
   * Fit each block together with all preceding blocks and test the increase in R².
   *
   * 逐块加入自变量，保留之前的所有区块，检验每一步的 R² 增量。
   *
   * @param iv - One row per observation, or `{ columns }` with one column per predictor.
   *
   * 每行一个观测，或用 `{ columns }` 按列传入，每列一个自变量。
   *
   * @param dv - Outcome values in the same observation order.
   *
   * 按相同观测顺序排列的因变量值。
   *
   * @param blockSizes - Positive integers summing to the predictor count.
   * Defaults to one predictor per block.
   *
   * 各区块的自变量数，须为正整数且总和等于自变量总数。默认每个区块一个自变量。
   *
   * @throws TypeError for mismatched dimensions, no predictors or fewer than k + 2 observations
   * for k predictors.
   *
   * 数据维度不一致、没有自变量或观测数少于 k + 2（k 为自变量数）时抛出 TypeError。
   */
  constructor(iv: Predictors, dv: number[], blockSizes?: number[]) {
    super(iv, dv)
    const sizes = blockSizes ?? this.ivMeans.map(() => 1)
    if (
      sizes.some((n) => !Number.isInteger(n) || n < 1) ||
      sizes.reduce((a, b) => a + b, 0) !== this.k
    )
      throw new Error(
        tx(
          '每个区块至少含一个变量，区块总长度应与自变量数一致',
          'Each block needs a predictor. Assign each predictor to one block',
        ),
      )
    this.#performSequentialRegression(sizes, Array.isArray(iv) ? undefined : iv.columns)
  }

  /**
   * Model with all blocks included.
   *
   * 包含所有区块的模型。
   */
  get model(): LinearRegressionStandard {
    return this.models[this.models.length - 1]
  }

  /**
   * Cumulative models in block order.
   *
   * 按区块顺序累积拟合的模型。
   */
  models: LinearRegressionStandard[] = []

  /**
   * Increase in R² from each block.
   *
   * 各区块带来的 R² 增量。
   */
  r2Changes: number[] = []

  /**
   * Partial F statistics for the added blocks.
   *
   * 各新增区块的偏 F 统计量。
   */
  fChanges: number[] = []

  /**
   * p-values for the partial F tests.
   *
   * 各区块偏 F 检验的 p 值。
   */
  pChanges: number[] = []

  /**
   * Predict with all blocks.
   *
   * 使用全部区块预测。
   *
   * @param x - Predictor values in input order.
   *
   * 按输入顺序排列的自变量值。
   *
   * @returns Predicted response.
   *
   * 因变量预测值。
   *
   * @throws TypeError if the number of predictors changes.
   *
   * 若自变量个数与建模时不同，则抛出 TypeError。
   */
  calc(x: number[]): number {
    return this.model.calc(x)
  }

  #performSequentialRegression(sizes: number[], columns?: number[][]): void {
    const subset = sizes.length > 1 ? this.subsets(columns) : undefined
    let end = 0
    for (const size of sizes) {
      end += size
      const currentIv = subset
        ? subset(Array.from({ length: end }, (_, j) => j))
        : columns
          ? { columns: columns.slice(0, end) }
          : this.iv.map((row) => row.slice(0, end))
      try {
        const model = new LinearRegressionStandard(currentIv, this.dv)
        // For the first block, the intercept-only model has residual sum of squares equal to SSt.
        const previous = this.models.at(-1)?.SSe ?? model.SSt
        // A perfect fit still has an R² increment but no error term for the F test.
        const gain = explained(previous, model.SSe)
        const fChange = model.SSe === 0 ? Number.NaN : gain / size / (model.SSe / model.dfE)
        this.models.push(model)
        this.r2Changes.push(gain / model.SSt)
        this.fChanges.push(fChange)
        this.pChanges.push(model.SSe === 0 ? Number.NaN : f2p(fChange, size, model.dfE))
      } catch (cause) {
        throw new Error(
          tx(
            '序列回归第 {0} 步无法拟合，请检查自变量共线性及有效样本量',
            'Step {0} failed. Check predictor collinearity and sample size',
            this.models.length + 1,
          ),
          { cause },
        )
      }
    }
  }
}

/**
 * Linear regression with stepwise predictor selection.
 *
 * 逐步选择自变量的线性回归。
 */
export class LinearRegressionStepwise extends RegressionData {
  readonly #columns: number[][]
  #subset?: (indices: number[]) => Subset
  /**
   * Select predictors by p-value. If none qualify, the model predicts the outcome mean.
   *
   * 按 p 值筛选自变量。若没有自变量入选，模型用因变量均值预测。
   *
   * @param iv - One row per observation, or `{ columns }` with one column per predictor.
   *
   * 每行一个观测，或用 `{ columns }` 按列传入，每列一个自变量。
   *
   * @param dv - Outcome values in the same observation order.
   *
   * 按相同观测顺序排列的因变量值。
   *
   * @param method - Forward selection, backward elimination or both.
   *
   * 前向选择、后向剔除或双向筛选。
   *
   * @param threshold - Add predictors below this p-value and remove those above it.
   *
   * p 值低于阈值时纳入，高于阈值时剔除。
   *
   * @throws TypeError for mismatched dimensions, no predictors or fewer than k + 2 observations
   * for k predictors.
   *
   * 数据维度不一致、没有自变量或观测数少于 k + 2（k 为自变量数）时抛出 TypeError。
   */
  constructor(
    iv: Predictors,
    dv: number[],
    method: 'forward' | 'backward' | 'both' = 'both',
    threshold = 0.05,
  ) {
    super(iv, dv)
    this.#columns = Array.isArray(iv) ? iv[0].map((_, j) => iv.map((row) => row[j])) : iv.columns
    this.#subset = this.subsets(this.#columns)
    this.#method = method
    this.#threshold = threshold
    this.#performStepwiseRegression()
    this.#subset = undefined
  }

  #method: 'forward' | 'backward' | 'both'

  #threshold: number

  #selectedIndices: number[] = []

  /**
   * Intercept followed by slopes in `selectedVariables` order.
   *
   * 截距在前，斜率按 `selectedVariables` 排列。
   */
  coefficients: number[] = []

  /**
   * Standard errors in coefficient order.
   *
   * 按系数顺序排列的标准误。
   */
  standardErrors: number[] = []

  /**
   * t statistics for the coefficients.
   *
   * 各系数的 t 统计量。
   */
  tValues: number[] = []

  /**
   * Two-sided p-values for the coefficients.
   *
   * 各系数双侧检验的 p 值。
   */
  pValues: number[] = []

  /**
   * Coefficient of determination (R²).
   *
   * 决定系数（R²）。
   */
  r2 = 0

  /**
   * Adjusted R².
   *
   * 调整后的 R²。
   */
  r2adj = 0

  /**
   * F statistic for the overall model.
   *
   * 模型整体的 F 统计量。
   */
  F = 0

  /**
   * p-value for the overall F test.
   *
   * 模型整体 F 检验的 p 值。
   */
  p = 0

  /**
   * Regression sum of squares.
   *
   * 回归平方和。
   */
  SSr = 0

  /**
   * Residual sum of squares.
   *
   * 残差平方和。
   */
  SSe = 0

  /**
   * Zero-based predictor indices in coefficient order.
   *
   * 按系数顺序排列的自变量索引，从 0 开始。
   */
  selectedVariables: number[] = []

  /**
   * Regression degrees of freedom (F numerator).
   *
   * 回归自由度（F 检验的分子自由度）。
   */
  dfR = 0

  /**
   * Residual degrees of freedom (F denominator).
   *
   * 残差自由度（F 检验的分母自由度）。
   */
  dfE = 0

  /**
   * Total degrees of freedom.
   *
   * 总自由度。
   */
  dfT = 0

  /**
   * Predict with the selected model.
   *
   * 使用筛选后的模型预测。
   *
   * @param x - All original predictors, including unselected ones, in input order.
   *
   * 按原顺序提供全部自变量，包括未入选的自变量。
   *
   * @returns Predicted response.
   *
   * 因变量预测值。
   *
   * @throws TypeError if the number of predictors changes.
   *
   * 若自变量个数与建模时不同，则抛出 TypeError。
   */
  calc(x: number[]): number {
    return this.dvMean + this.predictCentered(x, this.coefficients, this.selectedVariables)
  }

  #performStepwiseRegression() {
    const allIndices = Array.from({ length: this.k }, (_, i) => i)

    switch (this.#method) {
      case 'forward':
        this.#selectedIndices = []
        this.#forwardSelection(allIndices)
        break

      case 'backward':
        this.#selectedIndices = [...allIndices]
        this.#backwardElimination()
        break

      case 'both':
        this.#selectedIndices = []
        this.#bothSelection(allIndices)
        break
    }

    this.#buildFinalModel()
  }

  #forwardSelection(availableIndices: number[]) {
    let improved = true

    while (improved && this.#selectedIndices.length < this.k) {
      improved = false
      let bestIndex = -1
      let bestPValue = Number.POSITIVE_INFINITY

      for (const index of availableIndices) {
        if (this.#selectedIndices.includes(index)) {
          continue
        }

        const testIndices = [...this.#selectedIndices, index]
        const testIv = this.#extractSubsetIv(testIndices)

        try {
          const model = new LinearRegressionStandard(testIv, this.dv)
          // A perfect fit leaves no residual variance for further tests.
          if (model.SSe === 0) {
            this.#selectedIndices.push(index)
            return true
          }
          const pValue = model.pValues[model.pValues.length - 1]

          if (pValue < bestPValue && pValue < this.#threshold) {
            bestPValue = pValue
            bestIndex = index
            improved = true
          }
        } catch {
          // A singular candidate model does not rule out other predictors.
        }
      }

      if (improved && bestIndex !== -1) {
        this.#selectedIndices.push(bestIndex)
        const indexToRemove = availableIndices.indexOf(bestIndex)
        if (indexToRemove !== -1) {
          availableIndices.splice(indexToRemove, 1)
        }
      }
    }
    return false
  }

  // With no p-values to compare, drop only predictors whose removal preserves the perfect fit.
  #prunePerfectFit() {
    for (
      let i = this.#selectedIndices.length - 1;
      i >= 0 && this.#selectedIndices.length > 1;
      i--
    ) {
      const subset = this.#selectedIndices.filter((_, j) => j !== i)
      const reduced = new LinearRegressionStandard(this.#extractSubsetIv(subset), this.dv)
      if (reduced.SSe === 0) this.#selectedIndices = subset
    }
  }

  #backwardElimination() {
    while (this.#selectedIndices.length > 0) {
      let currentModel: LinearRegressionStandard
      try {
        currentModel = new LinearRegressionStandard(
          this.#extractSubsetIv(this.#selectedIndices),
          this.dv,
        )
      } catch (cause) {
        throw new Error(
          tx(
            '向后剔除无法拟合当前模型，请检查自变量共线性及有效样本量',
            'Backward elimination failed. Check predictor collinearity and sample size',
          ),
          { cause },
        )
      }
      if (currentModel.SSe === 0) return this.#prunePerfectFit()

      let worstPValue = this.#threshold
      let worstPosition = -1

      for (let i = 0; i < this.#selectedIndices.length; i++) {
        // Skip the intercept.
        const pValue = currentModel.pValues[i + 1]

        if (pValue > worstPValue) {
          worstPValue = pValue
          worstPosition = i
        }
      }

      if (worstPosition === -1) break
      this.#selectedIndices.splice(worstPosition, 1)
    }
  }

  #bothSelection(availableIndices: number[]) {
    let changed = true

    while (changed) {
      changed = false

      const prevLength = this.#selectedIndices.length
      if (this.#forwardSelection([...availableIndices])) return this.#prunePerfectFit()

      if (this.#selectedIndices.length > prevLength) {
        changed = true

        for (const index of this.#selectedIndices) {
          const pos = availableIndices.indexOf(index)
          if (pos !== -1) {
            availableIndices.splice(pos, 1)
          }
        }

        const beforeRemoval = [...this.#selectedIndices]
        this.#backwardElimination()

        if (this.#selectedIndices.length < beforeRemoval.length) {
          changed = true

          const removedIndices = beforeRemoval.filter(
            (index) => !this.#selectedIndices.includes(index),
          )
          availableIndices.push(...removedIndices)
        }
      }
    }
  }

  #extractSubsetIv(indices: number[]) {
    return this.#subset?.(indices) ?? { columns: indices.map((index) => this.#columns[index]) }
  }

  #buildFinalModel() {
    this.selectedVariables = [...this.#selectedIndices]

    if (this.selectedVariables.length === 0) {
      this.coefficients = [this.dvMean]
      this.standardErrors = [this.dvStd / Math.sqrt(this.n)]
      this.tValues = [this.coefficients[0] / this.standardErrors[0]]
      this.pValues = [t2p(Math.abs(this.tValues[0]), this.n - 1)]
      this.r2 = 0
      this.r2adj = 0
      this.F = 0
      this.p = 1
      this.SSe = this.SSt
      this.SSr = 0
      this.dfR = 0
      this.dfE = this.n - 1
      this.dfT = this.n - 1
    } else {
      const selectedIv = this.#extractSubsetIv(this.selectedVariables)
      const finalModel = new LinearRegressionStandard(selectedIv, this.dv)

      this.coefficients = finalModel.coefficients
      this.standardErrors = finalModel.standardErrors
      this.tValues = finalModel.tValues
      this.pValues = finalModel.pValues
      this.r2 = finalModel.r2
      this.r2adj = finalModel.r2adj
      this.F = finalModel.F
      this.p = finalModel.p
      this.SSr = finalModel.SSr
      this.SSe = finalModel.SSe
      this.dfR = finalModel.dfR
      this.dfE = finalModel.dfE
      this.dfT = finalModel.dfT
    }
  }
}

/**
 * Fit all predictors simultaneously by ordinary least squares.
 *
 * 用普通最小二乘法同时拟合所有自变量。
 */
export class LinearRegressionStandard extends RegressionData {
  /**
   * Slope covariance matrix in the original units, empty for a perfect fit.
   *
   * 原量纲下的斜率协方差矩阵，完全拟合时为空数组。
   */
  slopeCovariance: number[][] = []

  /**
   * Compute HC3 standard errors in coefficient order and each observation’s leverage,
   * residual and Cook’s distance. Row numbers start at 1. Returns `undefined` for a
   * perfect fit, leverage near 1 or a nonfinite Cook’s distance.
   *
   * 按系数顺序给出 HC3 标准误，并计算每条观测的杠杆值、残差和 Cook 距离。行号从 1 开始。
   * 若模型完全拟合、杠杆值接近 1 或 Cook 距离不是有限数，则返回 `undefined`。
   */
  diagnostics() {
    if (this.SSe === 0) return undefined
    const mse = this.SSe / this.dfE
    const hc = this.coefficients.map(() => 0)
    const observations = this.iv.map((row, i) => {
      const x = row.map((v, j) => this.centeredPredictor(v, j))
      const columns = this.slopeCovariance.map((r) => dot(r, x) / mse)
      const h = 1 / this.n + dot(x, columns)
      const residual =
        this.dv[i] - this.dv[0] - this.dvOffset - this.predictCentered(row, this.coefficients)
      const scaled = residual / (1 - h)
      const weights = [1 / this.n - dot(this.ivMeans, columns), ...columns]
      weights.forEach((w, j) => {
        hc[j] += (w * scaled) ** 2
      })
      return { row: i + 1, h, residual, cook: (scaled ** 2 * h) / ((this.k + 1) * mse) }
    })
    if (observations.some((o) => o.h >= 1 - 1e-10 || !Number.isFinite(o.cook))) return undefined
    return { errors: hc.map((v) => Math.sqrt(v)), observations }
  }
  /**
   * Variance inflation factors in predictor order, excluding the intercept.
   *
   * 按自变量顺序排列的方差膨胀因子，不含截距。
   */
  vif: number[] = []
  /**
   * Estimate the intercept and slopes. For a perfect fit, standard errors and test results are `NaN`.
   *
   * 估计截距和斜率。完全拟合时，标准误和检验结果为 `NaN`。
   *
   * @param iv - One row per observation, or `{ columns }` with one column per predictor.
   *
   * 每行一个观测，或用 `{ columns }` 按列传入，每列一个自变量。
   *
   * @param dv - Outcome values in the same observation order.
   *
   * 按相同观测顺序排列的因变量值。
   *
   * @throws TypeError for mismatched dimensions, no predictors or fewer than k + 2 observations
   * for k predictors.
   *
   * 数据维度不一致、没有自变量或观测数少于 k + 2（k 为自变量数）时抛出 TypeError。
   */
  constructor(iv: Predictors, dv: number[]) {
    super(iv, dv)
    this.#fitRegression(
      Array.isArray(iv) ? undefined : iv.columns,
      iv instanceof Subset ? iv : undefined,
    )
  }

  /**
   * Intercept followed by slopes in input order.
   *
   * 截距在前，斜率按自变量输入顺序排列。
   */
  coefficients: number[] = []

  /**
   * Standard errors in coefficient order.
   *
   * 按系数顺序排列的标准误。
   */
  standardErrors: number[] = []

  /**
   * t statistics for the coefficients.
   *
   * 各系数的 t 统计量。
   */
  tValues: number[] = []

  /**
   * Two-sided p-values for the coefficients.
   *
   * 各系数双侧检验的 p 值。
   */
  pValues: number[] = []

  /**
   * Coefficient of determination (R²).
   *
   * 决定系数（R²）。
   */
  r2 = 0

  /**
   * Adjusted R².
   *
   * 调整后的 R²。
   */
  r2adj = 0

  /**
   * F statistic for the overall model.
   *
   * 模型整体的 F 统计量。
   */
  F = 0

  /**
   * p-value for the overall F test.
   *
   * 模型整体 F 检验的 p 值。
   */
  p = 0

  /**
   * Regression sum of squares.
   *
   * 回归平方和。
   */
  SSr = 0

  /**
   * Residual sum of squares.
   *
   * 残差平方和。
   */
  SSe = 0

  /**
   * Regression degrees of freedom (F numerator).
   *
   * 回归自由度（F 检验的分子自由度）。
   */
  dfR = 0

  /**
   * Residual degrees of freedom (F denominator).
   *
   * 残差自由度（F 检验的分母自由度）。
   */
  dfE = 0

  /**
   * Total degrees of freedom.
   *
   * 总自由度。
   */
  dfT = 0

  /**
   * Predict the outcome for one observation.
   *
   * 预测单个观测的因变量值。
   *
   * @param x - Predictor values in input order.
   *
   * 按输入顺序排列的自变量值。
   *
   * @returns Predicted response.
   *
   * 因变量预测值。
   *
   * @throws TypeError if the number of predictors changes.
   *
   * 若自变量个数与建模时不同，则抛出 TypeError。
   */
  calc(x: number[]): number {
    return this.dvMean + this.predictCentered(x, this.coefficients)
  }

  #fitMultiple(raw?: number[][], subset?: Subset) {
    const { scaled, response: y, gram } = subset ? subset.design() : this.prepare(raw)
    const columns = subset ? subset.indices.map((j) => scaled[j]) : scaled
    const offset = (scaled.length * (scaled.length + 1)) / 2
    const inverse = inverseGram(columns, gram, subset?.indices)
    this.vif = inverse.map((row, i) => Math.max(1, row[i] * (this.n - 1)))
    // Refit residuals to reduce roundoff from correlated predictors.
    // Orthogonality to every predictor indicates that no further correction is needed.
    this.coefficients = Array<number>(this.k + 1).fill(0)
    let residuals = y
    for (let pass = 0; pass < 3; pass++) {
      const cross =
        pass === 0 && gram
          ? columns.map((_, j) => gram[offset + (subset?.indices[j] ?? j)])
          : columns.map((column) => dot(column, residuals))
      const tolerance = RELATIVE_TOLERANCE * Math.sqrt((this.n - 1) * this.SSe)
      if (pass > 0 && cross.every((v) => Math.abs(v) <= tolerance)) break
      for (let j = 0; j < this.k; j++) {
        this.coefficients[j + 1] += dot(inverse[j], cross) / this.ivStds[j]
      }
      if (pass === 0) residuals = Array<number>(this.n)
      if (raw && this.n * this.k >= 10000) {
        residuals.fill(0)
        for (let j = 0; j < this.k; j++) {
          const col = raw[j],
            b = this.coefficients[j + 1]
          for (let i = 0; i < this.n; i++) residuals[i] += b * this.centeredPredictor(col[i], j)
        }
        for (let i = 0; i < this.n; i++) residuals[i] = y[i] - residuals[i]
      } else
        for (let i = 0; i < this.n; i++) {
          let fitted = 0
          for (let j = 0; j < this.k; j++) {
            const value = raw ? raw[j][i] : this.iv[i][j]
            fitted += this.coefficients[j + 1] * this.centeredPredictor(value, j)
          }
          residuals[i] = y[i] - fitted
        }
      this.SSe = dot(residuals, residuals)
      if (isNegligibleSS(this.SSe, this.SSt)) break
    }
    return inverse
  }

  #fitRegression(raw?: number[][], subset?: Subset): void {
    if (!this.dvStd || this.ivStds.some((s) => !s))
      throw new Error(
        tx('变量缺少变异，无法拟合回归模型', 'Regression requires variation in the variables'),
      )
    let inverse: number[][]
    if (this.k === 1) {
      const { slope, error } = this.simpleFit(raw ? raw[0] : this.iv.map((row) => row[0]))
      this.coefficients = [0, slope]
      this.vif = [1]
      inverse = [[1 / (this.n - 1)]]
      this.SSe = error
    } else inverse = this.#fitMultiple(raw, subset)
    if (isNegligibleSS(this.SSe, this.SSt)) {
      this.SSe = 0
      // Judge negligible effects on the standardized scale to preserve small slopes in large units.
      for (let i = 0; i < this.k; i++) {
        if (Math.abs(this.coefficients[i + 1]) * this.ivStds[i] <= RELATIVE_TOLERANCE * this.dvStd)
          this.coefficients[i + 1] = 0
      }
    }
    this.coefficients[0] = this.dvMean - dot(this.ivMeans, this.coefficients.slice(1))
    this.SSr = explained(this.SSt, this.SSe)
    if (this.SSr === 0) this.SSe = this.SSt
    this.dfR = this.k
    this.dfE = this.n - this.k - 1
    this.dfT = this.n - 1
    this.r2 = this.SSr / this.SSt
    this.r2adj = 1 - ((1 - this.r2) * this.dfT) / this.dfE
    if (this.SSe === 0) {
      this.F = this.p = Number.NaN
      this.standardErrors = this.coefficients.map(() => Number.NaN)
      this.tValues = [...this.standardErrors]
      this.pValues = [...this.standardErrors]
      return
    }
    const mse = this.SSe / this.dfE
    this.slopeCovariance = inverse.map((row, i) =>
      row.map((v, j) => (mse * v) / this.ivStds[i] / this.ivStds[j]),
    )
    this.F = this.SSr / this.dfR / mse
    this.p = f2p(this.F, this.dfR, this.dfE)

    // The intercept depends on all slopes, so its variance must include their covariances.
    const weights = this.ivMeans.map((v, i) => v / this.ivStds[i])
    const leverage =
      1 / this.n +
      dot(
        weights,
        inverse.map((row) => dot(row, weights)),
      )
    this.standardErrors = [
      Math.sqrt(mse * leverage),
      ...inverse.map((row, i) => Math.sqrt(mse * row[i]) / this.ivStds[i]),
    ]
    this.tValues = this.coefficients.map((b, i) => b / this.standardErrors[i])
    this.pValues = this.tValues.map((t) => t2p(Math.abs(t), this.dfE))
  }
}

/**
 * Simple linear regression with an intercept. Import `LinearRegressionOne` from `psychpen/regression`.
 *
 * 含截距的一元线性回归。从 `psychpen/regression` 导入 `LinearRegressionOne`。
 */
export class LinearRegressionOne {
  /**
   * Fit a line to at least three pairs of observations. Both variables must vary.
   *
   * 用至少三对观测值拟合直线。两个变量都须有变异。
   *
   * @param x - Predictor values.
   *
   * 自变量值。
   *
   * @param y - Paired outcome values.
   *
   * 对应的因变量值。
   *
   * @throws TypeError for unequal lengths or fewer than three pairs.
   *
   * 两组数据长度不同或不足三对时抛出 TypeError。
   */
  constructor(x: number[], y: number[]) {
    if (x.length !== y.length)
      throw new TypeError(
        tx(
          '自变量与因变量的样本量须相同',
          'Predictors and outcome need the same number of observations',
        ),
      )
    if (x.length < 3)
      throw new TypeError(
        tx(
          '有效样本量不足，回归模型没有残差自由度',
          'Too few complete cases for residual degrees of freedom',
        ),
      )
    const predictor = regressionStats(x)
    const outcome = regressionStats(y)
    if (!predictor.std || !outcome.std)
      throw new Error(
        tx('变量缺少变异，无法拟合回归模型', 'Regression requires variation in the variables'),
      )
    this.#xOrigin = x[0]
    this.#xOffset = predictor.offset
    this.xMean = predictor.mean
    this.yMean = outcome.mean
    this.SSx = predictor.squares
    this.SSy = outcome.squares
    this.xStd = predictor.std
    this.yStd = outcome.std
    this.dfE = x.length - 2
    this.dfT = x.length - 1
    const { slope, error } = simpleFit(x, y, predictor.offset, outcome.offset, this.SSx)
    this.b1 = slope
    this.b0 = this.yMean - this.b1 * this.xMean
    this.SSt = this.SSy
    this.SSr = (this.b1 * Math.sqrt(this.SSx)) ** 2
    this.SSe = error
    if (isNegligibleSS(this.SSe, this.SSt)) {
      this.SSe = 0
      this.SSr = this.SSt
      this.r2 = 1
      this.F = this.t = this.p = this.SEb1 = Number.NaN
      return
    }
    this.r2 = this.SSr / this.SSt
    this.F = this.SSr / this.dfR / (this.SSe / this.dfE)
    this.t = Math.sign(this.b1) * Math.sqrt(Math.abs(this.F))
    this.p = f2p(this.F, this.dfR, this.dfE, false)
    this.SEb1 = Math.sqrt(this.SSe / this.dfE) / Math.sqrt(this.SSx)
  }
  /**
   * Two-sided t confidence interval for the slope (95% by default).
   *
   * 斜率的双侧 t 置信区间，默认置信水平为 95%。
   *
   * @param alpha - Significance level in (0, 1).
   *
   * 显著性水平，取值在 (0, 1) 内。
   *
   * @returns Lower and upper bounds, or `undefined` for a perfect fit.
   *
   * 下限和上限，完全拟合时返回 `undefined`。
   */
  slopeInterval(alpha = 0.05): [number, number] | undefined {
    checkAlpha(alpha)
    if (!Number.isFinite(this.SEb1)) return undefined
    const half = p2t(alpha, this.dfE) * this.SEb1
    return [this.b1 - half, this.b1 + half]
  }
  #xOrigin: number
  #xOffset: number
  /**
   * Standard error of the slope.
   *
   * 斜率的标准误。
   */
  SEb1: number
  /**
   * Sum of squared deviations from the mean of x.
   *
   * x 的离均差平方和。
   */
  SSx: number
  /**
   * Sum of squared deviations from the mean of y.
   *
   * y 的离均差平方和。
   */
  SSy: number
  /**
   * Predict the response on the fitted line.
   *
   * 用拟合直线预测因变量。
   *
   * @param x - Predictor value on its original scale.
   *
   * 自变量在原量尺上的取值。
   */
  calc(x: number): number {
    return this.yMean + this.b1 * (x - this.#xOrigin - this.#xOffset)
  }
  /**
   * Intercept.
   *
   * 截距。
   */
  b0: number
  /**
   * Slope.
   *
   * 斜率。
   */
  b1: number
  /**
   * Mean of x.
   *
   * x 的均值。
   */
  xMean: number
  /**
   * Mean of y.
   *
   * y 的均值。
   */
  yMean: number
  /**
   * Sample standard deviation of x.
   *
   * x 的样本标准差。
   */
  xStd: number
  /**
   * Sample standard deviation of y.
   *
   * y 的样本标准差。
   */
  yStd: number
  /**
   * F statistic for the overall model.
   *
   * 模型整体的 F 统计量。
   */
  F: number
  /**
   * t statistic for the slope.
   *
   * 斜率的 t 统计量。
   */
  t: number
  /**
   * Two-sided p-value for the slope.
   *
   * 斜率双侧检验的 p 值。
   */
  p: number
  /**
   * Coefficient of determination (R²).
   *
   * 决定系数（R²）。
   */
  r2: number
  /**
   * Regression degrees of freedom (F numerator).
   *
   * 回归自由度（F 检验的分子自由度）。
   */
  dfR = 1
  /**
   * Residual degrees of freedom (F denominator).
   *
   * 残差自由度（F 检验的分母自由度）。
   */
  dfE: number
  /**
   * Total degrees of freedom.
   *
   * 总自由度。
   */
  dfT: number
  /**
   * Total sum of squares.
   *
   * 总平方和。
   */
  SSt: number
  /**
   * Regression sum of squares.
   *
   * 回归平方和。
   */
  SSr: number
  /**
   * Residual sum of squares.
   *
   * 残差平方和。
   */
  SSe: number
}
