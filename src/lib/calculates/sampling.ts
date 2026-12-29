import { randomNormal } from 'psychpen/distributions'

import { tx } from '../locale'

export interface Population {
  mean: number
  std: number
  df: number
}
interface Trial {
  value: number
  sem: number
  t: number
}

const HALF = 10
const bins = () => Array.from({ length: 2 * HALF + 1 }, () => 0)
export function emptySummary() {
  return { count: 0, mean: 0, squaredDeviation: 0, meanSem: 0, values: bins(), scores: bins() }
}
export type Summary = ReturnType<typeof emptySummary>

/**
 * Draw one normal observation for `df = 0`. Otherwise summarize `df + 1` observations.
 * `df = 0` 时抽取一个正态观测值，否则汇总 `df + 1` 个观测值。
 */
export function drawTrial({ mean, std, df }: Population, draw = randomNormal): Trial {
  if (!df) return { value: draw(mean, std), sem: 0, t: 0 }
  // Work on the standard normal scale to avoid cancellation for large population means.
  let average = 0
  let sum = 0
  const n = df + 1
  for (let i = 1; i <= n; i++) {
    const z = draw()
    const delta = z - average
    average += delta / i
    sum += delta * (z - average)
  }
  const sem = Math.sqrt(sum / df / n)
  if (!sem)
    throw new Error(
      tx('样本标准误为零，请重新抽样', 'Sample standard error is zero. Draw a new sample'),
    )
  return { value: mean + std * average, sem: std * sem, t: average / sem }
}

export function valueAxis({ mean, std, df }: Population) {
  return { center: mean, width: std / Math.sqrt(df + 1) / 2 }
}
export const tAxis = { center: 0, width: 0.4 }

function bin(value: number, axis: typeof tAxis) {
  const position = HALF + Math.floor((value - axis.center) / axis.width + 0.5)
  return Math.min(2 * HALF, Math.max(0, position))
}

/** The first and last bins include the lower and upper tails. 首尾两组分别包含下尾和上尾。 */
export function intervals({ center, width }: typeof tAxis) {
  function edge(offset: number) {
    return String(Number((center + offset * width).toPrecision(5)))
  }
  return bins().map((_, i) => {
    const x = i - HALF
    const lo = edge(x - 0.5),
      hi = edge(x + 0.5)
    const range =
      i === 0
        ? tx('小于 {0}', 'Below {0}', hi)
        : i === 2 * HALF
          ? tx('大于等于 {0}', 'At least {0}', lo)
          : '[' + lo + ', ' + hi + ')'
    return { label: edge(x), range }
  })
}

/**
 * Update bin counts and running statistics without retaining individual trials.
 * 更新分箱计数和累积统计量，不保存单次抽样结果。
 */
export function accumulate(previous: Summary, batch: Trial[], population: Population): Summary {
  const summary = { ...previous, values: [...previous.values], scores: [...previous.scores] }
  const axis = valueAxis(population)
  for (const { value, sem, t } of batch) {
    summary.count++
    const delta = value - summary.mean
    summary.mean += delta / summary.count
    summary.squaredDeviation += delta * (value - summary.mean)
    summary.meanSem += (sem - summary.meanSem) / summary.count
    summary.values[bin(value, axis)]++
    if (population.df) summary.scores[bin(t, tAxis)]++
  }
  return summary
}
