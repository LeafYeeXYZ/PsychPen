import { tx } from '../locale.ts'
import { profilesKernel } from './kernels.ts'
import { threads, type Phase, type Model } from './parallel/jobs.ts'
import { runSync } from './parallel/sync.ts'
import { wasm } from './wasm.ts'

/**
 * Inputs for a Gaussian mixture with conditionally independent indicators.
 *
 * 高斯混合模型的输入，假设给定类别后各指标相互独立。
 */
export interface ProfileInput {
  /**
   * One column per indicator, with participants in the same order.
   *
   * 每个指标一列，各列被试顺序须一致。
   */
  columns: Float64Array[]
  /**
   * Largest candidate class count. Fitting starts with one class.
   *
   * 候选类别数上限，从一类开始拟合。
   */
  maxClasses: number
  /**
   * Random starts for each model with at least two classes.
   *
   * 每个多类别模型的随机起点数。
   */
  starts: number
  /**
   * Random seed for choosing initial class centers.
   *
   * 选择初始类别中心时的随机种子。
   */
  seed: number
  /**
   * Allow indicator variances to differ across classes.
   *
   * 允许指标方差在类别间不同。
   */
  varying: boolean
  /**
   * Class count to report. Omit to select the lowest BIC.
   *
   * 指定要报告的类别数。省略时选取 BIC 最低的模型。
   */
  selected?: number
  /**
   * Report likelihood and information criteria on standardized scales when true, original scales otherwise.
   *
   * 设为 `true` 时按标准化量尺报告似然和信息准则，否则采用原始量尺。
   */
  standardized: boolean
}
/**
 * Parameter estimates and class probabilities for a single mixture fit.
 *
 * 一次混合模型拟合得到的参数估计与类别概率。
 *
 * @inline
 */
export interface Fit {
  k: number
  means: Float64Array
  variances: Float64Array
  prior: Float64Array
  posterior: Float64Array
  ll: number
  iterations: number
}

/**
 * Fit and classification statistics for one candidate class count.
 *
 * 一个候选类别数对应的模型拟合与分类统计量。
 */
export interface Candidate {
  /**
   * Number of latent classes.
   *
   * 潜在类别数。
   */
  k: number
  /**
   * Number of free model parameters.
   *
   * 模型的自由参数个数。
   */
  parameters: number
  /**
   * Number of starting points tried.
   *
   * 尝试的起点数。
   */
  attempts: number
  /**
   * Number of starts that yielded a converged fit.
   *
   * 得到收敛解的起点数。
   */
  converged: number
  /**
   * Starts within 0.0001 of the best log likelihood before refinement, including the best start.
   *
   * 精细拟合前，对数似然与最大值之差不超过 0.0001 的起点数，含最优起点。
   */
  repeated: number
  /**
   * Log likelihood of the best fit, or `NaN` if no start converged.
   *
   * 最优解的对数似然。所有起点均未收敛时为 `NaN`。
   */
  ll: number
  /**
   * Bayesian information criterion. Lower values favor the model.
   *
   * 贝叶斯信息准则，越小越好。
   */
  bic: number
  /**
   * Akaike information criterion. Lower values favor the model.
   *
   * 赤池信息准则，越小越好。
   */
  aic: number
  /**
   * Sample-size-adjusted Bayesian information criterion. Lower values favor the model.
   *
   * 样本量校正的贝叶斯信息准则，越小越好。
   */
  sabic: number
  /**
   * Relative entropy. Higher values indicate clearer separation. Undefined (`NaN`) for one class.
   *
   * 相对熵，越高表示分类越清晰。只有一类时为 `NaN`。
   */
  entropy: number
  /**
   * Smallest class size after assigning each person to their most probable class.
   *
   * 按最大后验概率分类后，最小类别的人数。
   */
  minCount: number
}

function generator(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  }
}

// Weight new centers by squared distance to the nearest existing center (k-means++).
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

function workspace(columns: Float64Array[], max: number) {
  const n = columns[0].length,
    p = columns.length
  // One padding element lets the last unpaired class use the same SIMD load.
  const bytes = 8 * (n * (p + max) + 1 + max * (2 + 3 * p))
  if (bytes + 8 * n * (2 * p + 3 * max + 5) > 512 * 1024 ** 2) return
  const mod = wasm(profilesKernel, bytes, 'expectation', 'moments')
  if (!mod) return
  const { buffer } = mod.memory
  let offset = mod.base
  function take(size: number) {
    const view = new Float64Array(buffer, offset, size)
    offset += view.byteLength
    return view
  }
  for (const col of columns) take(n).set(col)
  const posterior = take(n * max + 1),
    weights = take(max),
    means = take(p * max),
    variances = take(p * max),
    precision = take(p * max),
    normalizer = take(max)
  return {
    posterior,
    weights,
    means,
    variances,
    precision,
    normalizer,
    expectation: (k: number) =>
      mod.expectation(
        mod.base,
        posterior.byteOffset,
        weights.byteOffset,
        means.byteOffset,
        precision.byteOffset,
        normalizer.byteOffset,
        n,
        p,
        k,
      ),
    moments: (k: number, varying: boolean) =>
      mod.moments(
        mod.base,
        posterior.byteOffset,
        weights.byteOffset,
        means.byteOffset,
        variances.byteOffset,
        n,
        p,
        k,
        Number(varying),
      ),
  }
}

function fit(
  x: Float64Array[],
  k: number,
  varying: boolean,
  initial: Float64Array | undefined,
  kernel: ReturnType<typeof workspace>,
  refine?: Fit,
): Fit | undefined {
  const p = x.length,
    n = x[0].length
  if (!initial) return
  const means = kernel?.means.subarray(0, k * p) ?? new Float64Array(k * p)
  means.set(initial)
  const variances = kernel?.variances.subarray(0, k * p) ?? new Float64Array(k * p)
  if (refine) variances.set(refine.variances)
  else variances.fill((n - 1) / n)
  const prior = refine?.prior.slice() ?? new Float64Array(k).fill(1 / k)
  const posterior = kernel?.posterior.subarray(0, n * k) ?? new Float64Array(n * k)
  const weights = kernel?.weights.subarray(0, k) ?? new Float64Array(k)
  const normalizer = kernel?.normalizer ?? new Float64Array(k)
  const precision = kernel?.precision.subarray(0, k * p) ?? new Float64Array(k * p)
  const tolerance = refine ? 1e-14 : 1e-9
  const limit = refine ? 250 : 500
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
    if (kernel) ll = kernel.expectation(k)
    else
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
          // Subtracting the larger posterior from one would erase tiny probabilities.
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
        // Compensate for rounding so late EM steps remain distinguishable in large samples.
        const term = peak - correction
        const next = ll + term
        correction = next - ll - term
        ll = next
      }
    if (!Number.isFinite(ll) || ll < previous - 1e-7) return
    // Class proportions can still shift after the log likelihood stabilizes.
    const stable = Math.abs(ll - previous) <= tolerance * (1 + Math.abs(ll))
    if (stable && (!refine || change <= 1e-14 || step === limit)) {
      if (weights.some((v) => v < 2 - 1e-8)) return
      return {
        k,
        means: kernel ? means.slice() : means,
        variances: kernel ? variances.slice() : variances,
        prior,
        posterior: kernel ? posterior.slice() : posterior,
        ll,
        iterations: step + (refine?.iterations ?? 0),
      }
    }
    if (weights.some((v) => v < 1e-8)) return
    previous = ll
    change = 0
    variances.fill(0)
    for (let c = 0; c < k; c++) {
      if (refine) change = Math.max(change, Math.abs(prior[c] - weights[c] / n))
      prior[c] = weights[c] / n
    }
    if (kernel && !refine) kernel.moments(k, varying)
    else
      for (let c = 0; c < k; c++) {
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
    // The previous precision is 1/(2σ²), so this measures relative change even for small variances.
    if (refine)
      for (let j = 0; j < variances.length; j++)
        change = Math.max(change, Math.abs(2 * precision[j] * variances[j] - 1))
  }
}

function classify(solution: Fit) {
  const { posterior, k, means } = solution
  const p = means.length / k,
    n = posterior.length / k
  // Ordering stabilizes labels without assigning an ordinal rank to the classes.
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
/**
 * Check whether latent profile analysis needs at most 512 MiB of estimated working memory.
 *
 * 检查拟合潜在剖面模型所需的估计内存是否在 512 MiB 以内。
 *
 * @param n - Number of complete observations.
 *
 * 完整观测数。
 * @param p - Number of indicator columns.
 *
 * 指标列数。
 * @param k - Largest candidate class count.
 *
 * 候选模型中的最大类别数。
 */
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

/**
 * Receive a message identifying the candidate model being fitted.
 *
 * 接收提示信息，了解当前拟合的候选模型。
 *
 * @inline
 */
type Progress = (
  /**
   * Class count and starting point for this fit.
   *
   * 本次拟合的类别数和起点编号。
   */
  message: string,
) => void

/**
 * Fit Gaussian latent profiles for each candidate class count.
 * `scales` retains the original means and SDs. Class indices in `membership` start at 0.
 *
 * 按各候选类别数拟合高斯潜在剖面模型。
 * `scales` 保留原始均值和标准差。`membership` 中的类别编号从 0 开始。
 *
 * @param input - Indicator columns and fitting settings. The function standardizes each column in place.
 * The `standardized` flag controls the reporting scale for likelihood and information criteria.
 *
 * 指标列和拟合设置。函数直接在输入列上做标准化。`standardized` 控制似然与信息准则的报告量尺。
 * @param progress - Receives the class count and start number before each fit.
 *
 * 在每次拟合前接收类别数和当前起点编号。
 */
export function estimateProfiles(input: ProfileInput, progress?: Progress) {
  return runSync(profilePlan(input, progress))
}

export function profileTask({ columns, k, varying }: Extract<Model, { kind: 'profiles' }>) {
  const kernel = workspace(columns, k)
  return (initial: Float64Array) =>
    initial.length ? fit(columns, k, varying, initial, kernel) : undefined
}

export function* profilePlan(input: ProfileInput, progress?: Progress) {
  const scales = input.columns.map(standardize)
  const { columns, maxClasses, seed, starts, selected, varying, standardized } = input
  const p = columns.length,
    n = columns[0].length
  const adjustment = standardized ? 0 : n * scales.reduce((s, v) => s + Math.log(v.sd), 0)
  let chosen: Fit | undefined,
    lowest = Infinity,
    bestK = 1
  const candidates: Candidate[] = []
  const kernel =
    maxClasses > 1 && n * p * starts * maxClasses >= 100_000
      ? workspace(columns, maxClasses)
      : undefined

  // Each additional class count adds starts with increasingly expensive EM steps.
  const workers = kernel
    ? threads(
        (n * p * starts * maxClasses * (maxClasses - 1)) / 50_000,
        8 * n * (3 * p + 4 * maxClasses + 5),
        starts,
      )
    : 1
  for (let k = 1; k <= maxClasses; k++) {
    const attempts = k === 1 ? 1 : starts
    const random = generator(seed + Math.imul(k, 2654435761))
    let best: Fit | undefined

    let winner = Infinity
    const likelihoods: number[] = []
    function collect(start: number, result: Fit | undefined) {
      if (!result) return
      likelihoods.push(result.ll)
      if (!best || result.ll > best.ll || (result.ll === best.ll && start < winner)) {
        best = result
        winner = start
      }
    }
    function initial(start: number) {
      progress?.(
        tx(
          '正在拟合 {0} 类模型 · 起点 {1} / {2}',
          'Fitting {0} classes · start {1} of {2}',
          k,
          start + 1,
          attempts,
        ),
      )

      // Degenerate starts may consume fewer random numbers than the class count.
      return initialize(columns, k, random)
    }
    if (k === 1 || workers === 1) {
      for (let start = 0; start < attempts; start++)
        collect(start, fit(columns, k, varying, initial(start), kernel))
    } else {
      let index = 0
      yield {
        workers,
        model: { kind: 'profiles', columns, k, varying },
        next() {
          if (index === attempts) return
          const start = index++
          const means = initial(start)
          return {
            input: means?.buffer ?? new ArrayBuffer(0),
            finish(result) {
              collect(
                start,
                result === null || result instanceof Float64Array
                  ? fit(columns, k, varying, means, kernel)
                  : result.fit,
              )
            },
          }
        },
      } satisfies Phase
    }
    const peak = best?.ll ?? NaN
    const repeated = likelihoods.filter((l) => Math.abs(l - peak) <= 1e-4).length
    if (best && k > 1) {
      const refined = fit(columns, k, varying, best.means, kernel, best)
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
