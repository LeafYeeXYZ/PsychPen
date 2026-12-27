import { adjustmentLabels } from './analysisOptions'
export type Correction = keyof typeof adjustmentLabels | 'none'
export const correlationCorrections = { none: '不校正', ...adjustmentLabels }
export function adjust(values: number[], method: Correction = 'none') {
  if (method === 'none') return values
  const n = values.length
  const order = values.map((_, i) => i).toSorted((a, b) => values[a] - values[b])
  const result = Array<number>(n)
  let previous = method === 'BH' ? 1 : 0
  for (let k = 0; k < n; k++) {
    const rank = method === 'BH' ? n - k - 1 : k
    const i = order[rank],
      p = values[i]
    if (method === 'BH') previous = Math.min(previous, (p * n) / (rank + 1))
    else if (method === 'holm') previous = Math.max(previous, Math.min(1, p * (n - rank)))
    else previous = Math.min(1, p * n)
    result[i] = previous
  }
  return result
}
