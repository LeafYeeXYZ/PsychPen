import { tx } from '../locale'
import { randomNormal } from '../statistics/distribution/z'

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

/** df 为 0 时做一次普通正态抽样，否则从正态总体抽取 df + 1 个观测。 */
export function drawTrial({ mean, std, df }: Population, draw = randomNormal): Trial {
  if (!df) return { value: draw(mean, std), sem: 0, t: 0 }
  // 先在标准正态尺度上估计均值和方差，避免总体均值很大时出现相消误差。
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

/** 首尾两组包含各自尾部，保证所有观测都被计数。 */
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

/** 只保留分箱计数和在线统计量，长时间运行不累积样本数组。 */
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
