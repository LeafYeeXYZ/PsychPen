import { tx, type Translate } from '../locale.ts'
import { adjustmentLabels } from './analysisOptions.ts'
export type Correction = keyof typeof adjustmentLabels | 'none'
export const correlationCorrections = (tr: Translate = tx) => ({
  none: tr('不校正', 'Unadjusted'),
  ...adjustmentLabels,
})
export function adjust(
  values: number[],
  method: Correction = 'none',
  family: 'all' | 'valid' = 'all',
) {
  if (method === 'none') return values
  const order: number[] = []
  for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) order.push(i)
  // 秩检验显式指定比较总数，重复测量沿用 p.adjust 去掉缺失项后的默认计数。
  const n = family === 'valid' ? order.length : values.length
  order.sort((a, b) => values[a] - values[b])
  const result = Array<number>(values.length).fill(NaN)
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
