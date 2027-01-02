import { tx } from '../locale'

export type {
  NormalPopulation as Population,
  NormalSummary as Summary,
} from 'psychpen/distributions'
const HALF = 10
export function valueAxis(mean: number, se: number) {
  return { center: mean, width: se / 2 }
}
export const tAxis = { center: 0, width: 0.4 }

export function intervals({ center, width }: typeof tAxis) {
  const digits = Math.max(0, Math.min(14, 3 - Math.floor(Math.log10(width))))
  function edge(offset: number) {
    return String(Number((center + offset * width).toFixed(digits)))
  }
  return Array.from({ length: 2 * HALF + 1 }, (_, i) => {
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
