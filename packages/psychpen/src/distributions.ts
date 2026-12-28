export * from './core/distribution/index.ts'
export * from './core/distribution/range.ts'
export * from './core/distribution/noncentral.ts'

import { choice } from './validation.ts'
export type Correction = 'none' | 'bonferroni' | 'holm' | 'BH'

/** Adjust a family of p-values. With 'valid', only finite tests count towards family size. */
export function adjustPValues(
  values: number[],
  method: Correction = 'none',
  family: 'all' | 'valid' = 'all',
) {
  choice(method, ['none', 'bonferroni', 'holm', 'BH'])
  choice(family, ['all', 'valid'])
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

/** 可复现的抽样序列。每次重算从记录中的种子重新开始。 */
export function generator(seed: number) {
  seedValue(seed)
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

import { seedValue } from './validation.ts'
