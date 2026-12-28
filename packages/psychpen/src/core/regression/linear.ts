import { tx } from '../../locale.ts'
import { checkAlpha } from '../../validation.ts'
import { sp } from '../base.ts'
import { checkSumOfSquares, isNegligibleSS, RELATIVE_TOLERANCE } from '../center.ts'
import { f2p, p2t, t2p } from '../distribution/index.ts'
import { columnStats, centeredProduct } from '../moments.ts'

function dot(a: number[], b: number[]) {
  return sp(a, b, [0, 0])
}

function regressionStats(values: number[]) {
  const stats = columnStats(values)
  checkSumOfSquares(stats.squares, [values])
  return stats
}

// 标准化列的 Gram 矩阵对称。每对列只做一次内积，再用列主元高斯–约旦消元求逆。
function inverseGram(columns: number[][]) {
  const n = columns.length
  const rows = Array.from({ length: n }, () => Array<number>(2 * n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      rows[i][j] = rows[j][i] = dot(columns[i], columns[j])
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

// 相邻模型的残差平方和可能仅有浮点舍入差异。使用相对容差以保留小量纲的信号。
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

// 一元回归直接累计中心积和残差。近乎完全拟合时不从总平方和中扣除回归平方和。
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

/** @inline */
type Predictors = number[][] | { columns: number[][] }

abstract class RegressionData {
  #iv: Predictors
  #dv: number[]
  protected readonly n: number
  protected readonly k: number
  readonly #ivOrigins: number[]
  readonly #ivOffsets: number[]
  readonly #firstSS: number
  protected readonly dvOffset: number
  /** 总平方和 (Total sum of squares) */
  readonly SSt: number
  readonly dvMean: number
  readonly dvStd: number
  readonly ivMeans: number[]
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
    this.#iv = iv
    this.#dv = dv
    const outcome = regressionStats(dv)
    this.dvMean = outcome.mean
    this.dvStd = outcome.std
    this.dvOffset = outcome.offset
    this.SSt = outcome.squares
    const predictors = byRow
      ? iv[0].map((_, i) => regressionStats(iv.map((row) => row[i])))
      : iv.columns.map(regressionStats)
    this.#firstSS = predictors[0].squares
    this.ivMeans = predictors.map((p) => p.mean)
    this.ivStds = predictors.map((p) => p.std)
    this.#ivOrigins = byRow ? [...iv[0]] : iv.columns.map((col) => col[0])
    this.#ivOffsets = predictors.map((p) => p.offset)
  }

  get iv(): number[][] {
    // Column-based callers only need rows for observation-level diagnostics.
    if (!Array.isArray(this.#iv)) {
      const { columns } = this.#iv
      this.#iv = this.#dv.map((_, i) => columns.map((col) => col[i]))
    }
    return this.#iv
  }

  get dv() {
    return this.#dv
  }

  protected simpleFit(x: number[]) {
    return simpleFit(x, this.dv, this.#ivOffsets[0], this.dvOffset, this.#firstSS)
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
 * Linear regression (sequential / hierarchical)
 *
 * 多元线性回归 (序列回归 / 分层回归)
 */
export class LinearRegressionSequential extends RegressionData {
  /**
	 * Linear regression (sequential / hierarchical)
	 *
	 * 多元线性回归 (序列回归 / 分层回归)
	 * @param iv independent variables (in order)
	 * @param dv dependent variable
	 * @throws {TypeError} At least one independent variable is required
	 * @throws {TypeError} The x and y data of linear regression must be equal
	 * @throws {TypeError} The dimension of independent variables must be equal
	 * @throws {TypeError} At least two more observations than predictors are required
	 * @example
	 * ```typescript

	 * const iv = [[1, 2], [2, 3], [3, 4], [4, 1], [5, 6]]
	 * const dv = [10, 22, 31, 38, 50]
	 * const lr = new LinearRegressionSequential(iv, dv)
	 * console.log(lr.model.coefficients)
	 * console.log(lr.calc([6, 7]))
	 * ```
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
   * Last model
   *
   * 最后一个模型
   */
  get model(): LinearRegressionStandard {
    return this.models[this.models.length - 1]
  }

  /**
   * Models for each step
   *
   * 每个步骤的模型
   */
  models: LinearRegressionStandard[] = []

  /**
   * R² change for each step
   *
   * 每个步骤的 R² 变化量
   */
  r2Changes: number[] = []

  /**
   * F change statistics for each step
   *
   * 每个步骤的 F 变化统计量
   */
  fChanges: number[] = []

  /**
   * P-values for F changes
   *
   * F 变化的 p 值
   */
  pChanges: number[] = []

  /**
   * Calculate the predicted value for given independent variables
   *
   * 计算给定自变量的预测值
   * @param x independent variables
   * @returns the predicted value
   * @throws {TypeError} The dimension of input must match the regression model
   */
  calc(x: number[]): number {
    return this.model.calc(x)
  }

  /**
   * Perform sequential regression analysis
   *
   * 执行序列回归分析
   * @private
   */
  #performSequentialRegression(sizes: number[], columns?: number[][]): void {
    let end = 0
    for (const size of sizes) {
      end += size
      const currentIv = columns
        ? { columns: columns.slice(0, end) }
        : this.iv.map((row) => row.slice(0, end))
      try {
        const model = new LinearRegressionStandard(currentIv, this.dv)
        // 第一步与仅含截距的模型比较，其残差平方和等于总平方和。
        const previous = this.models.at(-1)?.SSe ?? model.SSt
        // 完全拟合仍能计算解释量的增量，但 F 检验没有可用的误差项。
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
 * Linear regression (stepwise selection)
 *
 * 多元线性回归 (逐步回归)
 */
export class LinearRegressionStepwise extends RegressionData {
  readonly #columns: number[][]
  /**
	 * Linear regression (stepwise selection)
	 *
	 * 多元线性回归 (逐步回归)
	 * @param iv independent variables
	 * @param dv dependent variable
	 * @param method stepwise selection method
	 * @param threshold threshold for adding or removing variables
	 * @throws {TypeError} At least one independent variable is required
	 * @throws {TypeError} The x and y data of linear regression must be equal
	 * @throws {TypeError} The dimension of independent variables must be equal
	 * @throws {TypeError} At least two more observations than predictors are required
	 * @example
	 * ```typescript

	 * const iv = [[1, 2], [2, 3], [3, 4], [4, 1], [5, 6]]
	 * const dv = [10, 22, 31, 38, 50]
	 * const lr = new LinearRegressionStepwise(iv, dv)
	 * console.log(lr.coefficients)
	 * console.log(lr.calc([6, 7]))
	 * ```
	 */
  constructor(
    iv: Predictors,
    dv: number[],
    method: 'forward' | 'backward' | 'both' = 'both',
    threshold = 0.05,
  ) {
    super(iv, dv)
    this.#columns = Array.isArray(iv) ? iv[0].map((_, j) => iv.map((row) => row[j])) : iv.columns
    this.#method = method
    this.#threshold = threshold
    this.#performStepwiseRegression()
  }

  /**
   * Stepwise selection method
   *
   * 逐步选择方法
   */
  #method: 'forward' | 'backward' | 'both'

  /**
   * Threshold for adding or removing variables
   *
   * 添加或移除变量的阈值
   */
  #threshold: number

  /**
   * Selected variables indices
   *
   * 已选择的变量索引
   */
  #selectedIndices: number[] = []

  /**
   * Regression coefficients [b0, b1, b2, ...]
   * b0 is intercept, others correspond to selected variables
   *
   * 回归系数 [b0, b1, b2, ...]
   * b0是截距，其他对应选择的变量
   */
  coefficients: number[] = []

  /**
   * Standard errors of regression coefficients
   *
   * 回归系数的标准误
   */
  standardErrors: number[] = []

  /**
   * t-statistics for each coefficient
   *
   * 每个系数的 t 统计量
   */
  tValues: number[] = []

  /**
   * p-values for each coefficient
   *
   * 每个系数的 p 值
   */
  pValues: number[] = []

  /**
   * Determination coefficient (R²)
   *
   * 判定系数
   */
  r2 = 0

  /**
   * Adjusted determination coefficient
   *
   * 调整后的判定系数
   */
  r2adj = 0

  /**
   * F statistic
   *
   * F 统计量
   */
  F = 0

  /**
   * p-value for the F statistic
   *
   * F 统计量的 p 值
   */
  p = 0

  /**
   * Regression sum of squares
   *
   * 回归平方和
   */
  SSr = 0

  /**
   * Residual sum of squares
   *
   * 残差平方和
   */
  SSe = 0

  /**
   * Selected variables indices in order of selection
   *
   * 按选择顺序排列的已选择变量索引
   */
  selectedVariables: number[] = []

  /**
   * Degree of freedom for regression
   *
   * 回归自由度
   */
  dfR = 0

  /**
   * Degree of freedom for residuals
   *
   * 残差自由度
   */
  dfE = 0

  /**
   * Degree of freedom for total
   *
   * 总自由度
   */
  dfT = 0

  /**
   * Calculate the predicted value for given independent variables
   *
   * 计算给定自变量的预测值
   * @param x independent variables
   * @returns the predicted value
   * @throws {TypeError} The dimension of input must match the regression model
   */
  calc(x: number[]): number {
    return this.dvMean + this.predictCentered(x, this.coefficients, this.selectedVariables)
  }

  /**
   * 执行逐步回归
   */
  #performStepwiseRegression() {
    // 初始化所有可能的变量索引
    const allIndices = Array.from({ length: this.k }, (_, i) => i)

    switch (this.#method) {
      case 'forward':
        // 前向选择: 从空模型开始，逐步添加变量
        this.#selectedIndices = []
        this.#forwardSelection(allIndices)
        break

      case 'backward':
        // 后向消除: 从包含所有变量的模型开始，逐步移除变量
        this.#selectedIndices = [...allIndices]
        this.#backwardElimination()
        break

      case 'both':
        // 双向选择: 结合前向和后向，每步都考虑添加和移除变量
        this.#selectedIndices = []
        this.#bothSelection(allIndices)
        break
    }

    // 使用最终选择的变量构建回归模型
    this.#buildFinalModel()
  }

  /**
   * 前向选择算法
   */
  #forwardSelection(availableIndices: number[]) {
    let improved = true

    while (improved && this.#selectedIndices.length < this.k) {
      improved = false
      let bestIndex = -1
      let bestPValue = Number.POSITIVE_INFINITY

      // 尝试添加每个可用变量
      for (const index of availableIndices) {
        if (this.#selectedIndices.includes(index)) {
          continue
        }

        // 创建尝试模型 (当前已选 + 新变量)
        const testIndices = [...this.#selectedIndices, index]
        const testIv = this.#extractSubsetIv(testIndices)

        try {
          const model = new LinearRegressionStandard(testIv, this.dv)
          // 完全解释了剩余变异，后续变量的显著性检验不再有效。
          if (model.SSe === 0) {
            this.#selectedIndices.push(index)
            return true
          }
          // 检查新添加变量的p值 (最后一个系数的p值)
          const pValue = model.pValues[model.pValues.length - 1]

          // 如果显著性更好，更新最佳选择
          if (pValue < bestPValue && pValue < this.#threshold) {
            bestPValue = pValue
            bestIndex = index
            improved = true
          }
        } catch {
          // 如果模型有问题，跳过
        }
      }

      // 如果找到了显著的变量，添加到已选列表
      if (improved && bestIndex !== -1) {
        this.#selectedIndices.push(bestIndex)
        // 从可用变量中移除
        const indexToRemove = availableIndices.indexOf(bestIndex)
        if (indexToRemove !== -1) {
          availableIndices.splice(indexToRemove, 1)
        }
      }
    }
    return false
  }

  // 完全拟合时不能根据 p 值剔除变量。逐个移除，只接受仍能完全拟合的子模型。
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

  /**
   * 后向消除算法
   */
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

      // 检查每个当前在模型中的变量
      for (let i = 0; i < this.#selectedIndices.length; i++) {
        // 系数索引: i+1 (跳过截距)
        const pValue = currentModel.pValues[i + 1]

        // 寻找最不显著的变量
        if (pValue > worstPValue) {
          worstPValue = pValue
          worstPosition = i
        }
      }

      if (worstPosition === -1) break
      this.#selectedIndices.splice(worstPosition, 1)
    }
  }

  /**
   * 双向选择算法 (结合前向和后向)
   */
  #bothSelection(availableIndices: number[]) {
    let changed = true

    while (changed) {
      changed = false

      // 尝试前向添加
      const prevLength = this.#selectedIndices.length
      if (this.#forwardSelection([...availableIndices])) return this.#prunePerfectFit()

      // 如果有变量被添加
      if (this.#selectedIndices.length > prevLength) {
        changed = true

        // 更新可用变量
        for (const index of this.#selectedIndices) {
          const pos = availableIndices.indexOf(index)
          if (pos !== -1) {
            availableIndices.splice(pos, 1)
          }
        }

        // 尝试后向消除
        const beforeRemoval = [...this.#selectedIndices]
        this.#backwardElimination()

        // 如果有变量被移除
        if (this.#selectedIndices.length < beforeRemoval.length) {
          changed = true

          // 将被移除的变量添加回可用变量
          const removedIndices = beforeRemoval.filter(
            (index) => !this.#selectedIndices.includes(index),
          )
          availableIndices.push(...removedIndices)
        }
      }
    }
  }

  /**
   * 提取选定变量的子集
   */
  #extractSubsetIv(indices: number[]) {
    return { columns: indices.map((index) => this.#columns[index]) }
  }

  /**
   * 构建最终模型
   */
  #buildFinalModel() {
    // 保存选定变量的顺序
    this.selectedVariables = [...this.#selectedIndices]

    if (this.selectedVariables.length === 0) {
      // 如果没有变量被选中，创建一个仅有截距的模型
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
      // 使用选定的变量创建最终回归模型
      const selectedIv = this.#extractSubsetIv(this.selectedVariables)
      const finalModel = new LinearRegressionStandard(selectedIv, this.dv)

      // 复制最终模型的结果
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
 * Linear regression (standard regression / OLS / simultaneous entry)
 *
 * 多元线性回归 (标准多元回归 / 最小二乘法 / 同时进入法)
 */
export class LinearRegressionStandard extends RegressionData {
  /** 按原量纲排列的斜率协方差矩阵，不含截距。 */
  slopeCovariance: number[][] = []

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
  vif: number[] = []
  /**
	 * Linear regression (standard regression / OLS / simultaneous entry)
	 *
	 * 多元线性回归 (标准多元回归 / 最小二乘法 / 同时进入法)
	 * @param iv independent variables
	 * @param dv dependent variable
	 * @throws {TypeError} At least one independent variable is required
	 * @throws {TypeError} The x and y data of linear regression must be equal
	 * @throws {TypeError} The dimension of independent variables must be equal
	 * @throws {TypeError} At least two more observations than predictors are required
	 * @example
	 * ```typescript

	 * const iv = [[1, 2], [2, 3], [3, 4], [4, 1], [5, 6]]
	 * const dv = [10, 22, 31, 38, 50]
	 * const lr = new LinearRegressionStandard(iv, dv)
	 * console.log(lr.coefficients)
	 * console.log(lr.calc([6, 7]))
	 * ```
	 */
  constructor(iv: Predictors, dv: number[]) {
    super(iv, dv)
    this.#fitRegression(Array.isArray(iv) ? undefined : iv.columns)
  }

  /**
   * Regression coefficients [b0, b1, b2, ...]
   *
   * 回归系数 [b0, b1, b2, ...]
   */
  coefficients: number[] = []

  /**
   * Standard errors of regression coefficients
   *
   * 回归系数的标准误
   */
  standardErrors: number[] = []

  /**
   * t-statistics for each coefficient
   *
   * 每个系数的 t 统计量
   */
  tValues: number[] = []

  /**
   * p-values for each coefficient
   *
   * 每个系数的 p 值
   */
  pValues: number[] = []

  /**
   * Determination coefficient (R²)
   *
   * 判定系数
   */
  r2 = 0

  /**
   * Adjusted determination coefficient
   *
   * 调整后的判定系数
   */
  r2adj = 0

  /**
   * F statistic
   *
   * F 统计量
   */
  F = 0

  /**
   * p-value for the F statistic
   *
   * F 统计量的 p 值
   */
  p = 0

  /**
   * Regression sum of squares
   *
   * 回归平方和
   */
  SSr = 0

  /**
   * Residual sum of squares
   *
   * 残差平方和
   */
  SSe = 0

  /**
   * Regression degrees of freedom
   *
   * 回归自由度
   */
  dfR = 0

  /**
   * Residual degrees of freedom
   *
   * 残差自由度
   */
  dfE = 0

  /**
   * Total degrees of freedom
   *
   * 总自由度
   */
  dfT = 0

  /**
   * Calculate the predicted value for given independent variables
   *
   * 计算给定自变量的预测值
   * @param x independent variables
   * @returns the predicted value
   * @throws {TypeError} The dimension of input must match the regression model
   */
  calc(x: number[]): number {
    return this.dvMean + this.predictCentered(x, this.coefficients)
  }

  #fitMultiple(raw?: number[][]) {
    // 标准化自变量 Z 和中心化因变量 y，避免原始设计矩阵的截距列与大数值列近乎共线。
    const columns = this.ivStds.map((scale, j) => {
      const col = Array<number>(this.n)
      const source = raw?.[j]
      for (let i = 0; i < this.n; i++) {
        col[i] = this.centeredPredictor(source ? source[i] : this.iv[i][j], j) / scale
      }
      return col
    })
    const y = Array<number>(this.n)
    for (let i = 0; i < this.n; i++) y[i] = this.dv[i] - this.dv[0] - this.dvOffset
    const inverse = inverseGram(columns)
    this.vif = inverse.map((row, i) => Math.max(1, row[i] * (this.n - 1)))
    // 对高度相关的自变量，初解可能残留数值误差。用同一逆矩阵拟合中心化残差，
    // 当残差与自变量正交时停止，最多再修正两次。
    this.coefficients = Array<number>(this.k + 1).fill(0)
    let residuals = y
    for (let pass = 0; pass < 3; pass++) {
      const cross = columns.map((column) => dot(column, residuals))
      const tolerance = RELATIVE_TOLERANCE * Math.sqrt((this.n - 1) * this.SSe)
      if (pass > 0 && cross.every((v) => Math.abs(v) <= tolerance)) break
      for (let j = 0; j < this.k; j++) {
        this.coefficients[j + 1] += dot(inverse[j], cross) / this.ivStds[j]
      }
      if (pass === 0) residuals = Array<number>(this.n)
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

  /**
   * Fit the regression model
   *
   * 拟合回归模型
   * @private
   */
  #fitRegression(raw?: number[][]): void {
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
    } else inverse = this.#fitMultiple(raw)
    if (isNegligibleSS(this.SSe, this.SSt)) {
      this.SSe = 0
      // 只清除在标准化尺度上也低于浮点精度的贡献，保留大单位变量的真实小斜率。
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

    // 原量纲斜率的协方差为 MSE D⁻¹ (Z’Z)⁻¹ D⁻¹，D 是各列标准差组成的对角阵。
    // 截距为 y 均值减去斜率与 x 均值的内积，需包含斜率间的协方差。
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
 * One-variable linear regression
 *
 * 一元线性回归
 */
export class LinearRegressionOne {
  /**
	 * One-variable linear regression
	 *
	 * 一元线性回归
	 * @param x independent variable
	 * @param y dependent variable
	 * @throws {Error} The x and y data of linear regression must be equal
	 * @example
	 * ```typescript

	 * const x = [1, 2, 3, 4, 5]
	 * const y = [2, 3, 4, 5, 6]
	 * const lr = new LinearRegressionOne(x, y)
	 * console.log(lr.b0, lr.b1)
	 * console.log(lr.calc(6))
	 * ```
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
  /** Two-sided t interval for the slope. No inference is available for a perfect fit. */
  slopeInterval(alpha = 0.05): [number, number] | undefined {
    checkAlpha(alpha)
    if (!Number.isFinite(this.SEb1)) return undefined
    const half = p2t(alpha, this.dfE) * this.SEb1
    return [this.b1 - half, this.b1 + half]
  }
  #xOrigin: number
  #xOffset: number
  /**
   * Standard error of the estimate of the regression coefficient b1
   *
   * SEb1 (b1 的估计标准误)
   */
  SEb1: number
  /**
   * SSx (sum of squares of x)
   *
   * SSx
   */
  SSx: number
  /**
   * SSy (sum of squares of y)
   *
   * SSy
   */
  SSy: number
  /**
   * Calculate the predicted value of y for the given x
   *
   * 计算给定 x 的 y 预测值
   * @param x x value
   * @returns y value
   */
  calc(x: number): number {
    return this.yMean + this.b1 * (x - this.#xOrigin - this.#xOffset)
  }
  /**
   * Intercept
   *
   * 截距项
   */
  b0: number
  /**
   * Slope
   *
   * 斜率
   */
  b1: number
  /**
   * x mean
   *
   * x 均值
   */
  xMean: number
  /**
   * y mean
   *
   * y 均值
   */
  yMean: number
  /**
   * x standard deviation
   *
   * x 标准差
   */
  xStd: number
  /**
   * y standard deviation
   *
   * y 标准差
   */
  yStd: number
  /**
   * F statistic
   *
   * F 统计量
   */
  F: number
  /**
   * t statistic
   *
   * t 统计量
   */
  t: number
  /**
   * Significance
   *
   * 显著性
   */
  p: number
  /**
   * Determination coefficient
   *
   * 测定系数
   */
  r2: number
  /**
   * Regression degrees of freedom
   *
   * 回归自由度 (F 分布的分子自由度)
   */
  dfR = 1
  /**
   * Residual degrees of freedom
   *
   * 残差自由度 (F 分布的分母自由度)
   */
  dfE: number
  /**
   * Total degrees of freedom
   *
   * 总自由度
   */
  dfT: number
  /**
   * Total variation sum of squares
   *
   * 总变异平方和 (SST)
   */
  SSt: number
  /**
   * Regression sum of squares
   *
   * 回归平方和 (SSR)
   */
  SSr: number
  /**
   * Residual sum of squares
   *
   * 残差平方和 (SSE)
   */
  SSe: number
}
