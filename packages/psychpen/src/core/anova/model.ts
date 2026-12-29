import { tx } from '../../locale.ts'
import { ss, sum } from '../base.ts'
import { isNegligibleSS } from '../center.ts'
import { f2p } from '../distribution/index.ts'
import { type Checkpoint, project } from '../qr.ts'

function center(data: number[], groups: number[][]) {
  const origin = data[0]
  const column = new Float64Array(data.length)
  let start = 0
  const means = groups.map((indices) => {
    const first = data[indices[0]]
    let total = 0,
      correction = 0
    for (const i of indices) {
      const delta = data[i] - first - correction
      const next = total + delta
      correction = next - total - delta
      total = next
    }
    const offset = total / indices.length
    for (const i of indices) column[start++] = data[i] - first - offset
    return first - origin + offset
  })
  const grand = sum(means.map((v, i) => v * groups[i].length)) / data.length
  const deviations = means.map((v) => v - grand)
  const between = sum(deviations.map((v, i) => groups[i].length * v ** 2))
  return { column, deviations, origin, grand, total: between + ss(column, 0) }
}

export function modelTest(value: number, df1: number, error: number, df2: number) {
  const effect = isNegligibleSS(value, error) ? 0 : value
  const f = effect / df1 / (error / df2)
  return { df1, df2, f, p: f2p(f, df1, df2), eta: effect / (effect + error) }
}

// Retain only the QR coordinates needed for the slope test to avoid a full interaction matrix.
async function separateFits(
  columns: Float64Array[],
  sizes: number[],
  total: number,
  pause: Checkpoint,
) {
  const c = columns.length - 1
  const df = columns[0].length - sizes.length * (c + 1)
  if (df <= 0 || sizes.some((n) => n <= c)) return
  let start = 0,
    error = 0
  const fits = []
  for (const n of sizes) {
    const part = columns.map((v) => v.slice(start, start + n))
    if (!(await project(part, c, pause))) return
    error += ss(part[c].subarray(c), 0)
    fits.push(part.map((v) => v.slice(0, c)))
    start += n
  }
  if (isNegligibleSS(error, total)) return
  return { fits, df, error }
}

// Project the within-group QR coordinates and mean deviations weighted by √n onto
// the covariate-only model. Its residuals isolate the adjusted group effect without
// subtracting nearly equal residual sums of squares.
export async function groupModel(
  codes: number[],
  k: number,
  controls: number[][],
  outcomes: number[][],
  pause: Checkpoint,
) {
  const c = controls.length
  const df = codes.length - k - c
  if (df < outcomes.length)
    throw new Error(
      tx(
        '模型残差自由度不足，请增加完整样本或减少变量',
        'Too few residual degrees of freedom. Add complete cases or remove predictors',
      ),
    )
  const groups = Array.from({ length: k }, () => Array<number>())
  for (let i = 0; i < codes.length; i++) groups[codes[i]].push(i)
  const sizes = groups.map((g) => g.length)
  const data = []
  for (const raw of [...controls, ...outcomes]) {
    data.push(center(raw, groups))
    await pause()
  }
  const columns = data.map((v) => v.column)
  const separate =
    outcomes.length === 1 ? await separateFits(columns, sizes, data[c].total, pause) : undefined
  const singular = tx(
    '协变量与组别或其他协变量共线，无法估计模型',
    'A covariate is collinear with the group or another covariate',
  )
  if (!(await project(columns, c, pause))) throw new Error(singular)
  for (let j = 0; j < c; j++)
    if (columns[j][j] ** 2 <= 1e-14 * data[j].total) throw new Error(singular)
  const reduced = data.map(({ column, deviations }) => {
    const values = new Float64Array(k + c)
    values.set(column.subarray(0, c))
    for (let i = 0; i < k; i++) values[c + i] = Math.sqrt(sizes[i]) * deviations[i]
    return values
  })
  if (!(await project(reduced, c, pause))) throw new Error(singular)
  const responses = data.slice(c).map(({ column, total }, j) => {
    const residual = column.subarray(c)
    const effect = reduced[c + j].subarray(c)
    const error = ss(residual, 0)
    if (!Number.isFinite(error) || isNegligibleSS(error, total))
      throw new Error(
        tx(
          '因变量残差缺少变异，无法估计模型，请检查共线性和组内变异',
          'No residual variation. Check collinearity and within-group variation',
        ),
      )
    const test = modelTest(ss(effect, 0), k - 1, error, df)
    return { residual, effect, error, test }
  })
  return { sizes, data, df, responses, separate }
}
