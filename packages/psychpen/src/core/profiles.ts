import { tx } from '../locale.ts'
import type { Compute } from './compute.ts'
import { profileStarts, type Start } from './profileStarts.ts'
/** 局部独立的连续高斯混合。数据按列存储，在标准化尺度上优化以便统一检查方差退化。 */
export interface ProfileInput {
  columns: Float64Array[]
  maxClasses: number
  starts: number
  seed: number
  varying: boolean
  selected?: number
  standardized: boolean
}
/** @inline */
interface Fit {
  k: number
  means: Float64Array
  variances: Float64Array
  prior: Float64Array
  posterior: Float64Array
  ll: number
  iterations: number
}
export interface Candidate {
  k: number
  parameters: number
  attempts: number
  converged: number
  repeated: number
  ll: number
  bic: number
  aic: number
  sabic: number
  entropy: number
  minCount: number
}

function generator(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// 按与最近中心的平方距离抽取新中心，每次以等先验和总体方差开始。
function initialize(x: Float64Array[], k: number, random: () => number) {
  const p = x.length,
    n = x[0].length
  const means = new Float64Array(k * p)
  const distance = new Float64Array(n).fill(Infinity)
  let index = Math.floor(random() * n)
  for (let c = 0; c < k; c++) {
    for (let j = 0; j < p; j++) means[c * p + j] = x[j][index]
    if (c === k - 1) break
    let total = 0
    for (let i = 0; i < n; i++) {
      let d = 0
      for (let j = 0; j < p; j++) d += (x[j][i] - means[c * p + j]) ** 2
      distance[i] = Math.min(distance[i], d)
      total += distance[i]
    }
    if (total === 0) return
    let target = random() * total
    index = 0
    while (index < n - 1 && (target -= distance[index]) >= 0) index++
  }
  return means
}

function fit(
  x: Float64Array[],
  k: number,
  varying: boolean,
  random: () => number,
  refine?: Fit,
  warm?: Start,
  seed?: Float64Array,
): Fit | undefined {
  const p = x.length,
    n = x[0].length
  const init = refine ?? warm
  const means = init?.means.slice() ?? seed?.slice() ?? initialize(x, k, random)
  if (!means) return
  const variances = init?.variances.slice() ?? new Float64Array(k * p).fill((n - 1) / n)
  const prior = init?.prior.slice() ?? new Float64Array(k).fill(1 / k)
  const posterior = new Float64Array(n * k)
  const weights = new Float64Array(k)
  const normalizer = new Float64Array(k)
  const precision = new Float64Array(k * p)
  const tolerance = refine ? 1e-14 : 1e-9
  const limit = refine ? 250 : 500 - (warm?.iterations ?? 0)
  let change = Infinity
  let previous = -Infinity
  for (let step = 1; step <= limit; step++) {
    for (let c = 0; c < k; c++) {
      let norm = Math.log(prior[c])
      for (let j = 0; j < p; j++) {
        const t = c * p + j
        norm -= 0.5 * Math.log(2 * Math.PI * variances[t])
        precision[t] = 0.5 / variances[t]
      }
      normalizer[c] = norm
    }
    let ll = 0,
      correction = 0
    weights.fill(0)
    for (let i = 0; i < n; i++) {
      const offset = i * k
      let peak: number
      if (k === 2) {
        let left = normalizer[0],
          right = normalizer[1]
        for (let j = 0; j < p; j++) {
          const value = x[j][i]
          left -= (value - means[j]) ** 2 * precision[j]
          right -= (value - means[j + p]) ** 2 * precision[j + p]
        }
        peak = Math.max(left, right)
        // 只计算较小一项的相对概率。两端分别归一化，保留极小的后验概率。
        const first = left >= right
        const ratio = Math.exp(-Math.abs(left - right))
        const high = 1 / (1 + ratio),
          low = ratio * high
        posterior[offset] = first ? high : low
        posterior[offset + 1] = first ? low : high
        weights[0] += posterior[offset]
        weights[1] += posterior[offset + 1]
        peak += Math.log1p(ratio)
      } else {
        peak = -Infinity
        for (let c = 0; c < k; c++) {
          let log = normalizer[c]
          for (let j = 0; j < p; j++)
            log -= (x[j][i] - means[c * p + j]) ** 2 * precision[c * p + j]
          posterior[offset + c] = log
          peak = Math.max(peak, log)
        }
        let sum = 0
        for (let c = 0; c < k; c++) {
          const prob = Math.exp(posterior[offset + c] - peak)
          posterior[offset + c] = prob
          sum += prob
        }
        peak += Math.log(sum)
        for (let c = 0; c < k; c++) {
          posterior[offset + c] /= sum
          weights[c] += posterior[offset + c]
        }
      }
      // 补偿累加，避免大样本求和误差干扰最后几轮的似然比较。
      const term = peak - correction
      const next = ll + term
      correction = next - ll - term
      ll = next
    }
    if (!Number.isFinite(ll) || ll < previous - 1e-7) return
    // 似然稳定后，类别比例和后验概率仍可能变化。只对胜出的起点继续求精。
    const stable = Math.abs(ll - previous) <= tolerance * (1 + Math.abs(ll))
    if (stable && (!refine || change <= 1e-14 || step === limit)) {
      if (weights.some((v) => v < 2 - 1e-8)) return
      return {
        k,
        means,
        variances,
        prior,
        posterior,
        ll,
        iterations: step + (init?.iterations ?? 0),
      }
    }
    if (weights.some((v) => v < 1e-8)) return
    previous = ll
    change = 0
    variances.fill(0)
    for (let c = 0; c < k; c++) {
      if (refine) change = Math.max(change, Math.abs(prior[c] - weights[c] / n))
      prior[c] = weights[c] / n
      for (let j = 0; j < p; j++) {
        const index = c * p + j
        let sum = 0,
          ss = 0
        for (let i = 0; i < n; i++) sum += posterior[i * k + c] * x[j][i]
        const mean = sum / weights[c]
        if (refine) change = Math.max(change, Math.abs(mean - means[index]))
        means[index] = mean
        for (let i = 0; i < n; i++) ss += posterior[i * k + c] * (x[j][i] - means[index]) ** 2
        if (varying) variances[index] = ss / weights[c]
        else variances[j] += ss / n
      }
    }
    if (!varying) for (let c = 1; c < k; c++) variances.copyWithin(c * p, 0, p)
    if (variances.some((v) => !Number.isFinite(v) || v <= 1e-6)) return
    // precision 仍为上一轮的 1/(2σ²)，用相对变化检查小方差。
    if (refine)
      for (let j = 0; j < variances.length; j++)
        change = Math.max(change, Math.abs(2 * precision[j] * variances[j] - 1))
  }
}

function classify(solution: Fit) {
  const { posterior, k, means } = solution
  const p = means.length / k,
    n = posterior.length / k
  // 类别排序只用于固定输出标签，不暗示高低等级。
  const order = Array.from({ length: k }, (_, i) => i).toSorted((a, b) => {
    for (let j = 0; j < p; j++) {
      const delta = means[a * p + j] - means[b * p + j]
      if (Math.abs(delta) > 1e-10) return delta
    }
    return a - b
  })
  const counts = order.map(() => 0)
  const sums = order.map(() => 0)
  const membership = new Uint8Array(n)
  let uncertainty = 0
  for (let i = 0; i < n; i++) {
    let winner = 0,
      best = -1
    for (let c = 0; c < k; c++) {
      const v = posterior[i * k + order[c]]
      if (v > 0) uncertainty -= v * Math.log(v)
      if (v > best) {
        winner = c
        best = v
      }
    }
    membership[i] = winner
    counts[winner]++
    sums[winner] += best
  }
  return {
    order,
    counts,
    membership,
    average: sums.map((s, i) => s / counts[i]),
    entropy: k === 1 ? NaN : Math.max(0, 1 - uncertainty / (n * Math.log(k))),
  }
}

// Include the original and standardized data, best and current posteriors,
// one retained model, and the index/label arrays. Starts share work space.
export function profileFitsMemory(n: number, p: number, k: number) {
  return 8 * n * (2 * p + 4 * k + 5) <= 512 * 1024 ** 2
}

function standardize(column: Float64Array) {
  const n = column.length
  const mean = column.reduce((s, x) => s + x, 0) / n
  const sd = Math.sqrt(column.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1))
  if (!Number.isFinite(sd) || sd === 0 || column.every((x) => x === column[0]))
    throw new Error(
      tx('各剖面指标必须有变异且量尺有限', 'Each indicator needs variation and a finite scale'),
    )
  for (let i = 0; i < n; i++) column[i] = (column[i] - mean) / sd
  return { mean, sd }
}

/** @inline */
type Progress = (message: string) => void
type Seeds = { initial: Float64Array[]; starts: (Start | undefined)[] }
export function estimateProfiles(input: ProfileInput, progress?: Progress) {
  return estimate(input, input.columns.map(standardize), progress)
}

/** Parallelize early EM iterations. Recheck each start and refine the winner in double precision. */
export async function acceleratedProfiles(
  input: ProfileInput,
  compute: Compute,
  progress?: Progress,
) {
  const columns = input.columns.map((x) => x.slice())
  const scales = columns.map(standardize)
  const batches = new Map<number, Seeds>()
  for (let k = 2; k <= input.maxClasses; k++) {
    progress?.(tx('拟合 {0} 类模型', 'Fitting {0} classes', k))
    const random = generator(input.seed + Math.imul(k, 2654435761))
    const initial: Float64Array[] = []
    for (let i = 0; i < input.starts; i++) {
      const means = initialize(columns, k, random)
      if (!means) break
      initial.push(means)
    }
    if (initial.length === input.starts) {
      const starts = await profileStarts(columns, k, input.varying, initial, compute)
      batches.set(k, { initial, starts })
    }
  }
  return estimate({ ...input, columns }, scales, progress, batches)
}

function estimate(
  input: ProfileInput,
  scales: ReturnType<typeof standardize>[],
  progress?: Progress,
  batches?: Map<number, Seeds>,
) {
  const { columns, maxClasses, seed, starts, selected, varying, standardized } = input
  const p = columns.length,
    n = columns[0].length
  const adjustment = standardized ? 0 : n * scales.reduce((s, v) => s + Math.log(v.sd), 0)
  let chosen: Fit | undefined,
    lowest = Infinity,
    bestK = 1
  const candidates: Candidate[] = []
  for (let k = 1; k <= maxClasses; k++) {
    const attempts = k === 1 ? 1 : starts
    const random = generator(seed + Math.imul(k, 2654435761))
    let best: Fit | undefined
    let winner = -1
    const likelihoods: number[] = []
    for (let start = 0; start < attempts; start++) {
      progress?.(
        tx(
          '正在拟合 {0} 类模型 · 起点 {1} / {2}',
          'Fitting {0} classes · start {1} of {2}',
          k,
          start + 1,
          attempts,
        ),
      )
      const batch = batches?.get(k),
        warm = batch?.starts[start]
      let result = fit(columns, k, varying, random, undefined, warm, batch?.initial[start])
      if (!result && warm)
        result = fit(columns, k, varying, random, undefined, undefined, batch?.initial[start])
      if (!result) continue
      likelihoods.push(result.ll)
      if (!best || result.ll > best.ll) {
        best = result
        winner = start
      }
    }
    // 在相同停止条件下比较各起点，再对最优解继续迭代。
    // The winning fit starts from the original seed in Float64. In particular,
    // never report an approximate fixed point when refinement hits its cap.
    const batch = batches?.get(k)
    if (best && batch?.starts[winner]) {
      const replay = fit(columns, k, varying, random, undefined, undefined, batch.initial[winner])
      if (
        !replay ||
        Math.abs(replay.ll - best.ll) > 1e-5 ||
        likelihoods.some((ll) => ll > replay.ll + 1e-6)
      ) {
        batches?.delete(k)
        k--
        continue
      }
      best = replay
    }
    const peak = best?.ll ?? NaN
    if (batches?.has(k) && likelihoods.some((l) => Math.abs(Math.abs(l - peak) - 1e-4) < 1e-6)) {
      batches.delete(k)
      k--
      continue
    }
    const repeated = likelihoods.filter((l) => Math.abs(l - peak) <= 1e-4).length
    if (best && k > 1) {
      const refined = fit(columns, k, varying, random, best)
      if (refined && refined.ll >= best.ll) best = refined
    }
    const parameters = k * p + (varying ? k : 1) * p + k - 1
    const ll = best ? best.ll - adjustment : NaN
    const bic = -2 * ll + parameters * Math.log(n)
    const classified = best && classify(best)
    candidates.push({
      k,
      attempts,
      parameters,
      ll,
      bic,
      aic: -2 * ll + 2 * parameters,
      sabic: -2 * ll + parameters * Math.log((n + 2) / 24),
      entropy: classified?.entropy ?? NaN,
      minCount: classified ? Math.min(...classified.counts) : NaN,
      converged: likelihoods.length,
      repeated,
    })
    if (best && (selected === k || (selected === undefined && bic < lowest))) chosen = best
    if (bic < lowest) {
      lowest = bic
      bestK = k
    }
  }
  if (!chosen)
    throw new Error(
      tx(
        '指定类别数没有得到有效解，请减少类别数、增加起点或改用等方差模型',
        'No valid solution for this class count. Use fewer classes, more starts or equal variances',
      ),
    )
  return { chosen, scales, candidates, bestK, ...classify(chosen) }
}
