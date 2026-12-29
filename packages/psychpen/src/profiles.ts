export * from './core/profiles.ts'

import { estimateProfiles, profileFitsMemory } from './core/profiles.ts'
import { tx } from './locale.ts'
import { columns, seedValue } from './validation.ts'

export interface ProfileOptions {
  maxClasses?: number
  selected?: number
  starts?: number
  seed?: number
  varying?: boolean
  standardized?: boolean
  onProgress?: (message: string) => void
}

/**
 * Fit Gaussian latent profiles with diagonal within-class covariance matrices. Class labels start at 1.
 * 拟合类内协方差矩阵为对角阵的高斯潜在剖面模型。类别编号从 1 开始。
 */
export function latentProfiles(data: number[][], options: ProfileOptions = {}) {
  const {
    maxClasses = 4,
    selected,
    starts = 10,
    seed = 2026,
    varying = false,
    standardized = true,
    onProgress,
  } = options
  const n = columns(data, 2, Math.max(10, maxClasses * 3))
  if (
    !Number.isInteger(maxClasses) ||
    maxClasses < 1 ||
    maxClasses > 8 ||
    (selected !== undefined &&
      (!Number.isInteger(selected) || selected < 1 || selected > maxClasses))
  )
    throw new RangeError(
      tx('类别数应为 1 至 8', 'Use 1–8 latent classes and select a fitted class count'),
    )
  if (
    !Number.isInteger(starts) ||
    starts < 2 ||
    starts > 100 ||
    data.length > 30 ||
    !profileFitsMemory(n, data.length, maxClasses)
  )
    throw new RangeError(
      tx('请检查指标数、起点数或候选类别数', 'Check indicator count, starts and candidate models'),
    )
  const { chosen, order, scales, membership, counts, average, bestK, candidates, entropy } =
    estimateProfiles(
      {
        columns: data.map((v) => new Float64Array(v)),
        maxClasses,
        selected,
        starts,
        seed: seedValue(seed),
        varying,
        standardized,
      },
      onProgress,
    )
  const means = order.map((c) =>
    scales.map(({ mean, sd }, j) => mean + sd * chosen.means[c * data.length + j]),
  )
  const sd = order.map((c) =>
    scales.map((scale, j) => scale.sd * Math.sqrt(chosen.variances[c * data.length + j])),
  )
  const posterior = Array.from(membership, (_, i) =>
    order.map((c) => chosen.posterior[i * chosen.k + c]),
  )
  return {
    bestK,
    classes: chosen.k,
    candidates,
    entropy,
    means,
    sd,
    counts,
    average,
    membership: membership.map((v) => v + 1),
    posterior,
  }
}
