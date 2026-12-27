import { adjustmentLabels } from './analysisOptions'
export type Correction = keyof typeof adjustmentLabels | 'none'
export const correlationCorrections = { none: '不校正', ...adjustmentLabels }
export function adjust(values: number[], method: Correction = 'none') {
  if (method === 'none') return values
  const n = values.length
  // 只给有效的 p 排序，比较总数仍包括无法检验的项目，与 p.adjust(..., n=总数) 一致。
  const order: number[] = []
  for (let i = 0; i < n; i++) if (Number.isFinite(values[i])) order.push(i)
  order.sort((a, b) => values[a] - values[b])
  const result = Array<number>(n).fill(NaN)
  let previous = method === 'BH' ? 1 : 0
  for (let k = 0; k < order.length; k++) {
    const rank = method === 'BH' ? order.length - k - 1 : k
    const i = order[rank],
      p = values[i]
    if (method === 'BH') previous = Math.min(previous, (p * n) / (rank + 1))
    else if (method === 'holm') previous = Math.max(previous, Math.min(1, p * (n - rank)))
    else previous = Math.min(1, p * n)
    result[i] = previous
  }
  return result
}
