export * from './core/distribution/index.ts'
export * from './core/distribution/range.ts'
export * from './core/distribution/noncentral.ts'

import { choice } from './validation.ts'
export type Correction = 'none' | 'bonferroni' | 'holm' | 'BH'

/**
 * Adjust p-values for multiple tests. With `family: 'valid'`, count only finite p-values.
 * 校正多重检验的 p 值。设为 `family: 'valid'` 时，仅将有限的 p 值计入检验总数。
 */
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

/**
 * Create a reproducible generator of uniform draws in `[0, 1)` from a seed.
 * 用种子创建可复现的 `[0, 1)` 均匀随机数生成器。
 */
export function generator(seed: number) {
  seedValue(seed)
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

import { seedValue } from './validation.ts'
