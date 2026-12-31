import { tx } from '../../locale.ts'
import { mean, sum } from '../base.ts'
import { centerGroups, isNegligibleSS, pairedSums } from '../center.ts'
import { f2p, t2p } from '../distribution/index.ts'
import { project, type Checkpoint } from '../qr.ts'
import { pairedDifference, sphere } from './repeated.ts'

function weightedSS(values: number[], weights: number[]) {
  let total = 0
  for (let i = 0; i < values.length; i++) total += weights[i] * (values[i] - values[0])
  const center = total / sum(weights)
  let ss = 0
  for (let i = 0; i < values.length; i++) ss += weights[i] * (values[i] - values[0] - center) ** 2
  return ss
}

function transpose(rows: number[][]) {
  return rows[0].map((_, j) => rows.map((row) => row[j]))
}

// Mixed designs retain the summation order used for paired observations.
function cellMean(values: number[], origin: number, mixed: boolean) {
  let total = 0
  for (const value of values) total += value - origin
  const center = total / values.length
  if (mixed) return center
  let residual = 0,
    correction = 0
  for (const value of values) {
    const delta = value - origin - center
    const next = residual + delta
    correction +=
      Math.abs(residual) >= Math.abs(delta) ? residual - next + delta : delta - next + residual
    residual = next
  }
  return center + (residual + correction) / values.length
}

// Type III marginal means weight cells equally. Their precision depends on the harmonic mean of cell sizes.
function precision(counts: number[]) {
  return counts.length ** 2 / sum(counts.map((n) => 1 / n))
}
function marginal(means: number[][], counts: number[][]) {
  return weightedSS(means.map(mean), counts.map(precision))
}

// Cell means fit the full model exactly. Their size-weighted residual sum of squares
// under the additive model isolates the interaction.
async function interactionSS(means: number[][], counts: number[][], pause: Checkpoint) {
  const a = means.length,
    b = means[0].length
  const columns = Array.from({ length: a + b }, () => new Float64Array(a * b))
  const y = columns[a + b - 1]
  for (let i = 0; i < a; i++)
    for (let j = 0; j < b; j++) {
      const row = i * b + j
      const weight = Math.sqrt(counts[i][j])
      columns[i][row] = weight
      if (j) columns[a + j - 1][row] = weight
      y[row] = weight * means[i][j]
    }
  if (!(await project(columns, a + b - 1, pause)))
    throw new Error(
      tx('无法估计两因素的交互效应', 'The interaction between the two factors is not estimable'),
    )
  let ss = 0
  for (let i = a + b - 1; i < y.length; i++) ss += y[i] ** 2
  return ss
}

function effect(
  total: number,
  value: number,
  df1: number,
  residual: number,
  df2: number,
  epsilon = 1,
) {
  const ss = isNegligibleSS(value, total) ? 0 : value
  const error = isNegligibleSS(residual, total) ? 0 : residual
  const mse = error / df2
  const f = mse > 0 ? ss / df1 / mse : NaN
  const p = mse > 0 ? f2p(f, df1, df2) : NaN
  const corrected =
    epsilon === 1 ? p : mse > 0 && epsilon > 0 ? f2p(f, df1 * epsilon, df2 * epsilon) : NaN
  return { ss, df1, df2, mse, f, p, eta: ss / (ss + error), epsilon, corrected }
}

function comparisons(
  means: number[],
  counts: number[],
  mse: number,
  df: number,
  paired?: Float64Array[],
) {
  const pairs = []
  for (let i = 0; i < means.length; i++)
    for (let j = i + 1; j < means.length; j++) {
      const diff = means[i] - means[j]
      const se = Math.sqrt(
        paired ? paired[i][j] / (df * counts[i]) : mse * (1 / counts[i] + 1 / counts[j]),
      )
      const t = se > 0 ? diff / se : NaN
      pairs.push({ i, j, diff, se, df, t, p: se > 0 ? t2p(t, df) : NaN })
    }
  return pairs
}

/**
 * Fit a two-factor ANOVA to observations grouped by cell.
 *
 * 用按单元格分组的观测值拟合双因素方差分析模型。
 *
 * @param cells - `cells[a][b]` holds the sample for levels `a` of A and `b` of B. Every cell needs data.
 *
 * `cells[a][b]` 存放因素 A 的水平 `a` 与因素 B 的水平 `b` 对应的样本。每个单元格都要有数据。
 *
 * @param mixed - Set to `true` for repeated measures on B. Within each group A, align participants across B levels.
 *
 * 因素 B 为重复测量因素时设为 `true`。在 A 的每个组内，B 各水平下的被试顺序须一致。
 *
 * @param pause - Callback awaited between fitting steps.
 *
 * 拟合步骤之间调用并等待其完成的回调函数。
 *
 * @param origin - Centering value for the calculations. Defaults to the first observation in the first cell.
 *
 * 计算时的平移基准值，默认为首个单元格的首条观测值。
 *
 * @returns Cell summaries, main effects, interaction and simple effects.
 *
 * 各单元格的描述统计、主效应、交互作用和简单效应。
 */
export async function factorial(
  cells: number[][][],
  mixed: boolean,
  pause: Checkpoint,
  origin = cells[0][0][0],
) {
  const a = cells.length,
    b = cells[0].length
  const counts = cells.map((row) => row.map((v) => v.length))
  const summaries = cells.map((row) =>
    mixed ? pairedSums(row) : { ...centerGroups(row), subjects: 0, error: 0 },
  )
  const means = cells.map((row) => row.map((v) => cellMean(v, origin, mixed)))
  const within = cells.map((row, i) =>
    row.map((sample, j) => {
      const center = summaries[i].local[j]
      let squares = 0
      for (const v of sample) squares += (v - sample[0] - center) ** 2
      return squares
    }),
  )
  const deviations = within.map((row, i) => row.map((v, j) => Math.sqrt(v / (counts[i][j] - 1))))
  const error = sum(within.map(sum))
  const sizes = counts.map((row) => row[0])
  const total = error + weightedSS(means.flat(), counts.flat())
  const df = mixed ? sum(sizes) - a : sum(counts.map(sum)) - a * b
  const byColumn = transpose(means),
    columnCounts = transpose(counts)
  const main = [],
    simple = []
  const pooled = Array.from({ length: b }, () => new Float64Array(b))
  for (let i = 0; i < a; i++) {
    const row = means[i],
      n = sizes[i]
    let eps = 1
    let paired: Float64Array[] | undefined
    if (mixed) {
      paired = row.map(() => new Float64Array(b))
      for (let j = 0; j < b; j++) {
        for (let k = j + 1; k < b; k++) {
          const ss = pairedDifference(cells[i][j], cells[i][k]).variance * (n - 1)
          paired[j][k] = paired[k][j] = ss
          pooled[j][k] = pooled[k][j] += ss
        }
        await pause()
      }
      if (b > 2) eps = isNegligibleSS(summaries[i].error, total) ? NaN : sphere(paired).gg
      for (const values of paired)
        for (let j = 0; j < b; j++) if (isNegligibleSS(values[j], total)) values[j] = 0
    }
    const test = effect(
      total,
      weightedSS(row, counts[i]),
      b - 1,
      mixed ? summaries[i].error : error,
      mixed ? (n - 1) * (b - 1) : df,
      eps,
    )
    simple.push({ test, pairs: comparisons(row, counts[i], test.mse, mixed ? n - 1 : df, paired) })
    await pause()
  }
  for (let j = 0; j < b; j++) {
    const col = byColumn[j],
      ns = columnCounts[j]
    const residual = mixed ? sum(within.map((row) => row[j])) : error
    const test = effect(total, weightedSS(col, ns), a - 1, residual, df)
    simple.push({ test, pairs: comparisons(col, ns, test.mse, df) })
    await pause()
  }
  let sphericity
  if (mixed) {
    const groupMeans = means.map(mean)
    const profiles = transpose(means.map((row, i) => row.map((v) => v - groupMeans[i])))
    const between = b * weightedSS(groupMeans, sizes)
    const subjects = sum(summaries.map((v) => v.subjects))
    const residual = sum(summaries.map((v) => v.error))
    // The Type III time effect weights groups equally. The interaction weights profiles by group size.
    const time = precision(sizes) * sum(profiles.map((col) => mean(col) ** 2))
    const interaction = sum(profiles.map((col) => weightedSS(col, sizes)))
    if (b > 2)
      sphericity = isNegligibleSS(residual, total)
        ? { w: NaN, p: NaN, gg: NaN }
        : sphere(pooled, df)
    const eps = sphericity?.gg ?? 1
    main.push(
      effect(total, between, a - 1, subjects, df),
      effect(total, time, b - 1, residual, df * (b - 1), eps),
      effect(total, interaction, (a - 1) * (b - 1), residual, df * (b - 1), eps),
    )
  } else {
    main.push(
      effect(total, marginal(means, counts), a - 1, error, df),
      effect(total, marginal(byColumn, columnCounts), b - 1, error, df),
      effect(total, await interactionSS(means, counts, pause), (a - 1) * (b - 1), error, df),
    )
  }
  return {
    counts,
    means: means.map((row) => row.map((v) => origin + v)),
    deviations,
    main,
    simple,
    sphericity,
  }
}
