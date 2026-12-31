/**
 * Fit latent profiles, compare candidate models and estimate class membership probabilities.
 *
 * 拟合潜在剖面，比较候选模型并估计类别归属概率。
 *
 * @module profiles
 */

export {
  profileFitsMemory,
  estimateProfiles,
  type ProfileInput,
  type Candidate,
} from './core/profiles.ts'

import { estimateProfiles, profileFitsMemory } from './core/profiles.ts'
import { tx } from './locale.ts'
import { columns, seedValue } from './validation.ts'

/**
 * Candidate class counts and estimation settings for latent profile analysis.
 *
 * 潜在剖面分析的候选类别数与估计设置。
 */
export interface ProfileOptions {
  /**
   * Fit models from one class through this count (1–8, default 4).
   *
   * 从一类拟合到此类别数，取 1 至 8，默认为 4。
   */
  maxClasses?: number
  /**
   * Class count to report, from 1 to `maxClasses`. Omit to select the model with the lowest BIC.
   *
   * 指定要报告的类别数，取 1 至 `maxClasses`。默认选择 BIC 最低的模型。
   */
  selected?: number
  /**
   * Random starts per model with two or more classes, from 2 to 100. Defaults to 10.
   *
   * 每个多类别模型的随机起点数，取 2 至 100，默认为 10。
   */
  starts?: number
  /**
   * Integer random seed from 0 to 2,147,483,647. Defaults to 2026.
   *
   * 随机种子，取 0 至 2,147,483,647 之间的整数，默认为 2026。
   */
  seed?: number
  /**
   * Allow each indicator’s variance to vary by class. By default each variance is equal across classes.
   *
   * 允许各指标的方差随类别变化。默认每个指标的方差在各类间相等。
   */
  varying?: boolean
  /**
   * Report likelihood and information criteria on standardized scales by default.
   * Class means and SDs always use the original scales.
   *
   * 默认按标准化量尺报告似然和信息准则。各类的均值和标准差始终采用原始量尺。
   */
  standardized?: boolean
  /**
   * Receive a message before each fit.
   *
   * 每次拟合前接收进度提示。
   *
   * @param message - Number of classes, current start number and total starts for this model.
   *
   * 当前模型的类别数、起点编号和起点总数。
   */
  onProgress?: (message: string) => void
}

/**
 * Fit Gaussian latent profiles with uncorrelated indicators within each class.
 * Each row of `posterior` gives one person’s probabilities in class order. `membership`
 * gives the class with the highest probability, numbered from 1.
 *
 * 拟合高斯潜在剖面模型，假定同一类别内各指标互不相关。
 * `posterior` 每行按类别顺序列出一名被试的后验概率。`membership` 给出概率最高的类别，编号从 1 开始。
 *
 * @param data - Two to 30 nonconstant indicator columns in matching participant order.
 * Supply at least 10 complete cases and at least three times as many cases as `maxClasses`.
 *
 * 每个指标一列，共 2 至 30 列，各列须有变异且被试顺序一致。完整记录数至少为 10，且不低于 `maxClasses` 的三倍。
 * @param options - Candidate models and estimation settings. Set `selected` to choose a class count or omit it to minimize BIC.
 *
 * 候选模型和估计设置。用 `selected` 指定类别数，省略时选取 BIC 最小的模型。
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
