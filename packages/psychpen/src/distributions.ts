/**
 * Convert test statistics to probabilities and critical values, adjust p-values and draw random samples.
 *
 * 计算检验统计量对应的概率和临界值，校正 p 值并生成随机样本。
 *
 * @module distributions
 */

export { c2p, p2c, f2p, p2f, t2p, p2t, p2z, z2p, randomNormal } from './core/distribution/index.ts'
export {
  normalSimulation,
  type NormalPopulation,
  type NormalSummary,
} from './core/normalSimulation.ts'
export { studentizedRange } from './core/distribution/range.ts'
export {
  distributionProbability,
  distributionDensity,
  type ProbabilityDistribution,
  type ProbabilityQuery,
} from './core/probability.ts'

import { choice } from './validation.ts'
/**
 * Adjustment for multiple tests. `BH` controls the false discovery rate.
 *
 * 多重检验校正方法。`BH` 用于控制错误发现率。
 */
export type Correction = 'none' | 'bonferroni' | 'holm' | 'BH'

/**
 * Return p-values in input order after adjusting for multiple tests.
 *
 * 按输入顺序返回多重检验校正后的 p 值。
 *
 * @param values - One p-value per test. Use `NaN` for missing results.
 *
 * 每项检验一个 p 值。缺失结果用 `NaN` 表示。
 *
 * @param method - Bonferroni, Holm or Benjamini–Hochberg (`'BH'`). The default `'none'` returns the original array.
 *
 * 可选 Bonferroni、Holm 或 Benjamini–Hochberg（`'BH'`）校正。默认 `'none'` 直接返回原数组。
 *
 * @param family - Count all planned tests by default, or only finite p-values with `'valid'`.
 *
 * 默认按计划检验总数校正。设为 `'valid'` 时，只计入 p 值为有限数的检验。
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
 *
 * 用种子创建可复现的 `[0, 1)` 均匀随机数生成器。
 *
 * @param seed - Integer from 0 to 2,147,483,647. Reuse the seed to restart the same sequence.
 *
 * 取 0 至 2,147,483,647 之间的整数。用相同种子重新创建生成器，可从头复现同一序列。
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
