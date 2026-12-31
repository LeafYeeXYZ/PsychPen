import { tx } from '../../locale.ts'
import { isNegligibleSS } from '../center.ts'
import { resample } from '../parallel/resample.ts'
import { runSync } from '../parallel/sync.ts'
import { type Progress, regressions, summary } from './fit.ts'
import { rowSampler } from './sample.ts'

/**
 * Grouped data, path indices and bootstrap settings for multiple mediation.
 *
 * 多重中介分析的分组数据、路径索引和重抽样设置。
 */
export interface MultipleJob {
  /**
   * One set of aligned columns per group, ordered as X, mediators, Y and optional controls.
   *
   * 每组提供一套按行对齐的数据列，依次为 X、各中介变量、Y 和可选的控制变量。
   */
  groups: Float64Array[][]
  /**
   * Pairs of predictor and outcome column indices from `mediationPaths`, starting at zero.
   *
   * 由 `mediationPaths` 返回的预测变量与因变量列索引对，索引从 0 开始。
   */
  edges: [number, number][]
  /**
   * Indices into `edges` for each indirect path, ordered from X to Y.
   *
   * 每条间接路径在 `edges` 中对应的索引，按从 X 到 Y 的顺序排列。
   */
  pathIndex: number[][]
  /**
   * Number of mediators in each group.
   *
   * 各组的中介变量个数。
   */
  nM: number
  /**
   * Use `true` for serial mediation in column order and `false` for parallel mediation.
   *
   * 设为 `true` 时按列顺序拟合链式中介模型，设为 `false` 时拟合平行中介模型。
   */
  serial: boolean
  /**
   * Required valid resamples per group. Each group allows up to `2 * B` attempts.
   *
   * 每组所需的有效重抽样次数。每组最多尝试 `2 * B` 次。
   */
  B: number
  /**
   * Random seed for resampling groups in input order.
   *
   * 按输入顺序在各组内重抽样时使用的随机种子。
   */
  seed: number
}

/**
 * Fit a parallel or serial mediation model per group and bootstrap differences between groups.
 * `estimates` lists path coefficients, specific indirect effects, the total indirect effect,
 * the direct effect and the total effect. Each row gives the estimate, bootstrap SE, bounds of
 * the 95% percentile interval and standardized estimate.
 *
 * 分组拟合平行或链式中介模型，用重抽样估计组间差异的置信区间。
 * `estimates` 依次列出路径系数、各条路径的间接效应、总间接效应、直接效应和总效应。
 * 每行依次为估计值、重抽样标准误、95% 百分位置信区间的下限与上限、标准化估计值。
 *
 * @param job - Grouped columns and matching path indices from `mediationPaths`.
 *
 * 分组数据列及由 `mediationPaths` 生成的对应路径索引。
 *
 * @param progress - Receives the number of valid resamples so far and the target across all groups.
 *
 * 接收各组合计的有效重抽样次数和目标总次数。
 *
 * @returns For `i < j`, `differences[j][i]` gives unstandardized effects in group i minus those in group j,
 * excluding path coefficients. `attempts` counts resampling attempts per group.
 *
 * 当 `i < j` 时，`differences[j][i]` 给出第 i 组减去第 j 组的非标准化效应差，不含路径系数。
 * `attempts` 记录每组尝试重抽样的次数。
 */
export function multiple(job: MultipleJob, progress?: Progress) {
  return runSync(multiplePlan(job, progress))
}

export function multipleTask({
  columns,
  edges,
  pathIndex,
  nM,
  serial,
}: Omit<MultipleJob, 'groups' | 'B' | 'seed'> & { columns: Float64Array[] }) {
  const y = nM + 1
  const direct = edges.findIndex(([from, to]) => from === 0 && to === y)
  function effects(coefficients: number[]) {
    const results = coefficients.slice()
    let indirect = 0
    for (const path of pathIndex) {
      let product = 1
      for (const index of path) product *= coefficients[index]
      results.push(product)
      indirect += product
    }
    results.push(indirect, coefficients[direct], coefficients[direct] + indirect)
    return results
  }

  // Putting shared predictors first lets all path regressions reuse one QR factorization.
  const controls = columns.slice(y + 1)
  const k = controls.length
  const order = [columns[0], ...controls, ...columns.slice(1, y + 1)]
  const position = (j: number) => (j === 0 ? 0 : j > y ? j - y : k + j)
  const fit = regressions(order)
  function slopes() {
    const coefficients: Float64Array[] = []
    for (let i = 1; i <= y; i++)
      coefficients.push(fit.slopes(k + i, serial || i === y ? k + i : k + 1))
    return edges.map(([from, to]) => coefficients[to - 1][position(from)])
  }

  const evaluate = (idx: Uint32Array) => (fit.fit(idx) ? effects(slopes()) : undefined)
  return {
    fit,
    slopes,
    effects,
    evaluate,
    width: edges.length + pathIndex.length + 3,
    position,
    k,
    y,
  }
}

export function* multiplePlan(
  { groups, edges, pathIndex, nM, serial, B, seed }: MultipleJob,
  progress?: Progress,
) {
  const sample = rowSampler(seed)
  const attempts = groups.map(() => 0)
  const estimates: number[][][] = []
  const differences: number[][][][] = []
  const runs: Float64Array[][] = []

  for (const [g, columns] of groups.entries()) {
    const model = { kind: 'multiple' as const, columns, edges, pathIndex, nM, serial }
    const { fit, slopes, effects, evaluate, position, k, y } = multipleTask(model)
    if (!fit.fit())
      throw new Error(
        tx(
          '路径回归发生完全共线，请检查重复或线性相关的变量',
          'Perfect collinearity. Check the paths for duplicate or linearly dependent variables',
        ),
      )
    if (isNegligibleSS(fit.error(), fit.sums[k + y]))
      throw new Error(
        tx(
          '路径模型完全拟合，请检查因变量和预测变量的线性关系',
          'Perfect fit. Check for a linear dependence between the outcome and predictors',
        ),
      )
    const original = slopes()
    const point = effects(original)
    const standard = effects(
      edges.map(
        ([from, to], i) =>
          original[i] * (Math.sqrt(fit.sums[position(from)]) / Math.sqrt(fit.sums[position(to)])),
      ),
    )
    if (!standard.every(Number.isFinite))
      throw new Error(
        tx(
          '路径模型未稳定收敛，请检查变量量纲与共线性',
          'Unstable path estimates. Check variable scales and collinearity',
        ),
      )
    const draws = point.map(() => new Float64Array(B))

    const { used: valid, attempts: tries } = yield* resample(
      model,
      evaluate,
      sample,
      draws,
      2 * B,
      progress &&
        ((used, _, ok) => {
          if (ok) progress(g * B + used, groups.length * B)
        }),
    )
    attempts[g] = tries
    if (valid < B)
      throw new Error(
        tx(
          '有效重抽样不足，请检查各组的样本量与变量变异',
          'Too few valid bootstrap samples. Check group sizes and variation',
        ),
      )
    estimates.push(point.map((value, j) => [...summary(value, draws[j]), standard[j]]))
    const effectsOnly = draws.slice(edges.length)
    const diff = new Float64Array(B)
    differences.push(
      runs.map((previous, i) =>
        previous.map((a, j) => {
          const b = effectsOnly[j]
          for (let r = 0; r < B; r++) diff[r] = a[r] - b[r]
          const index = edges.length + j
          return summary(estimates[i][index][0] - point[index], diff)
        }),
      ),
    )
    runs.push(effectsOnly)
  }
  return { estimates, differences, attempts }
}
