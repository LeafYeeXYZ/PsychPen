import { sum } from './core/base.ts'
import { unitResidual } from './core/correlation/partial.ts'
import { squareUnit } from './core/moments.ts'
import { uniformSampler } from './core/random.ts'
import { alternatives, type Alternative } from './core/ttest/inference.ts'
import { tx } from './locale.ts'
import type { TTestOptions } from './tests.ts'
import { choice, columns, seedValue, vector } from './validation.ts'

/**
 * Defaults and enumeration limit for permutation tests.
 *
 * 置换检验的默认设置与枚举上限。
 */
export const permutationDefaults = {
  /**
   * Number of random draws.
   *
   * 随机置换次数。
   */
  permutations: 9999,
  /**
   * Random seed.
   *
   * 随机种子。
   */
  seed: 1,
  /**
   * Maximum number of exact arrangements or random draws.
   *
   * 精确枚举的排列数或随机置换次数上限。
   */
  limit: 1_000_000,
} as const

/**
 * Settings for independent, paired and Pearson correlation permutation tests.
 *
 * 独立样本、配对样本和 Pearson 相关系数置换检验的设置。
 */
export interface PermutationOptions {
  /**
   * `auto` (default) enumerates up to 1,000,000 arrangements and otherwise samples at random.
   * `exact` rejects larger spaces. `random` always samples with replacement.
   *
   * 默认的 `auto` 在排列数不超过 100 万时精确枚举，否则随机抽取。
   * `exact` 在超限时报错，`random` 始终有放回地抽取排列。
   */
  method?: 'auto' | 'exact' | 'random'
  /**
   * Random draws, 1–1,000,000 (default 9,999). Draws times the number of pairs
   * or the smaller group size may not exceed 100,000,000.
   *
   * 随机置换次数，取 1 至 100 万的整数（默认 9,999）。次数与配对数或较小组人数的乘积不能超过 1 亿。
   */
  permutations?: number
  /**
   * Integer seed from 0 to 2,147,483,647 (default 1). Keep row order fixed to reproduce draws.
   *
   * 取 0 至 2,147,483,647 的整数种子（默认 1）。复现抽样时请保持行序一致。
   */
  seed?: number
  /**
   * Direction relative to the null value. The default two-sided test compares absolute deviations.
   *
   * 相对于原假设值的检验方向。默认双侧，按偏离原假设值的绝对值比较。
   */
  alternative?: Alternative
}

/**
 * Observed effect and permutation inference, counting tied arrangements with their multiplicities.
 *
 * 观测效应和置换检验结果，取值相同的不同排列分别计数。
 */
export interface PermutationResult {
  /**
   * Observed mean difference (first minus second) or Pearson’s r.
   *
   * 观测均值差（前者减后者）或 Pearson 相关系数 r。
   */
  statistic: number
  /**
   * Test direction.
   *
   * 检验方向。
   */
  alternative: Alternative
  /**
   * Method used after resolving `auto`.
   *
   * 实际采用的置换方式。
   */
  method: 'exact' | 'random'
  /**
   * Enumerated arrangements (including the original) or random draws.
   *
   * 枚举的排列数（含原排列）或随机抽取次数。
   */
  permutations: number
  /**
   * Arrangements at least as extreme as observed. Scores within floating-point
   * rounding tolerance count as ties.
   *
   * 与观测结果同样极端或更极端的排列数。浮点舍入容差内的结果视为并列。
   */
  extreme: number
  /**
   * Seed used for random draws, absent for exact results.
   *
   * 随机置换所用的种子，精确枚举时省略。
   */
  seed?: number
  /**
   * Fraction of extreme arrangements. Random tests add one to both numerator and denominator.
   *
   * 极端排列占比。随机置换时分子和分母各加 1。
   */
  p: number
}

type Random = () => number

function test(
  statistic: number,
  observed: number,
  scale: number,
  arrangements: number,
  width: number,
  {
    method = 'auto',
    permutations = permutationDefaults.permutations,
    seed = permutationDefaults.seed,
    alternative = 'two.sided',
  }: PermutationOptions,
  score: (index: number, random?: Random) => number,
): PermutationResult {
  const { limit } = permutationDefaults
  choice(method, ['auto', 'exact', 'random'])
  choice(alternative, alternatives)
  seedValue(seed)
  if (!Number.isFinite(statistic))
    throw new RangeError(
      tx(
        '均值差超出数值范围，请调整单位',
        'The mean difference is outside the numeric range. Rescale the data.',
      ),
    )
  if (!Number.isInteger(permutations) || permutations < 1 || permutations > limit)
    throw new RangeError(
      tx('随机置换次数须为 1 至 {0} 的整数', 'Use 1–{0} random permutations.', limit),
    )
  if (method === 'exact' && arrangements > limit)
    throw new RangeError(
      tx(
        '排列数超过 {0}，请选择随机置换',
        'More than {0} arrangements. Choose random permutations.',
        limit,
      ),
    )
  const exact = method !== 'random' && arrangements <= limit
  const count = exact ? arrangements : permutations
  if (!exact && count * width > 100_000_000)
    throw new RangeError(
      tx(
        '当前样本量下随机置换次数最多为 {0}',
        'For this sample size, use at most {0} random permutations.',
        Math.floor(100_000_000 / width),
      ),
    )
  const random = exact ? undefined : uniformSampler(seed)
  const tail = (v: number) =>
    alternative === 'two.sided' ? Math.abs(v) : alternative === 'less' ? -v : v
  // Reordering products or summands can shift a mathematical tie by a few ulps.
  const threshold = tail(observed) - 32 * Number.EPSILON * scale
  let extreme = 0
  for (let i = 0; i < count; i++) if (tail(score(i, random)) >= threshold) extreme++
  return {
    statistic,
    alternative,
    permutations: count,
    extreme,
    ...(exact
      ? { method: 'exact' as const, p: extreme / count }
      : { method: 'random' as const, seed, p: (extreme + 1) / (count + 1) }),
  }
}

// Reject the incomplete last block of 32-bit words to keep every index equiprobable.
function shuffle(order: Uint32Array, size: number, random: Random) {
  for (let i = 0; i < size; i++) {
    const remaining = order.length - i
    const block = Math.floor(4294967296 / remaining)
    let offset
    do offset = Math.floor((random() * 4294967296) / block)
    while (offset >= remaining)
    const j = i + offset
    ;[order[i], order[j]] = [order[j], order[i]]
  }
}

function nextGroup(order: Uint32Array, k: number) {
  let i = k - 1
  while (order[i] === order.length - k + i) i--
  order[i]++
  while (++i < k) order[i] = order[i - 1] + 1
}

// Subtract a common origin only when both columns are close to it. With mixed
// magnitudes an extreme first value could instead erase the smaller observations.
function meanDifference(
  x: readonly number[],
  y: readonly number[],
  unit: number,
  pool: Float64Array,
) {
  const close = (v: number) => Math.abs(v - y[0]) <= Math.abs(y[0]) / 2
  const origin = x.every(close) && y.every(close) ? y[0] / unit : 0
  for (let i = 0; i < x.length; i++) pool[i] = x[i] / unit - origin
  for (let i = 0; i < y.length; i++) pool[x.length + i] = y[i] / unit - origin
  if (x.length === y.length) {
    for (let i = x.length; i < pool.length; i++) pool[i] *= -1
    const statistic = (sum(pool) / x.length) * unit
    for (let i = x.length; i < pool.length; i++) pool[i] *= -1
    return statistic
  }
  return (
    (sum(pool.subarray(0, x.length)) / x.length - sum(pool.subarray(x.length)) / y.length) * unit
  )
}

/**
 * Test a mean difference by reallocating the pooled observations with group sizes fixed.
 * Under the null, the first group after subtracting `mu` must be exchangeable with the second.
 *
 * 保持组大小不变，合并两组观测并重新分组以检验均值差。原假设下，第一组减去 `mu` 后应与第二组可交换。
 *
 * @param x - First group, at least two finite observations.
 *
 * 第一组，至少两个有限观测值。
 *
 * @param y - Second independent group, at least two finite observations.
 *
 * 独立的第二组，至少两个有限观测值。
 *
 * @param options - Permutation settings and null mean difference `mu` (first minus second, default 0).
 *
 * 置换设置与原假设均值差 `mu`（第一组减第二组，默认 0）。
 *
 * @returns Observed mean difference and the permutation test result.
 *
 * 观测均值差及置换检验结果。
 */
export function independentPermutationTest(
  x: readonly number[],
  y: readonly number[],
  { mu = 0, ...options }: PermutationOptions & Pick<TTestOptions, 'mu'> = {},
): PermutationResult {
  vector(x, 2)
  vector(y, 2)
  vector([mu])
  const n = x.length + y.length
  const k = Math.min(x.length, y.length)
  let arrangements = 1
  for (let i = 1; i <= k && arrangements <= permutationDefaults.limit; i++)
    arrangements = (arrangements * (n - i + 1)) / i
  const unit = squareUnit([x, y, [mu]])
  const pool = new Float64Array(n)
  const statistic = meanDifference(x, y, unit, pool)
  for (let i = 0; i < x.length; i++) pool[i] -= mu / unit
  // The centered sum in the smaller group is proportional to the mean difference.
  const center = sum(pool) / n
  const direction = k === x.length ? 1 : -1
  let scale = 0
  for (let i = 0; i < n; i++) {
    pool[i] = direction * (pool[i] - center)
    scale = Math.max(scale, Math.abs(pool[i]))
  }
  const observed = sum(direction === 1 ? pool.subarray(0, k) : pool.subarray(x.length))
  const order = Uint32Array.from({ length: n }, (_, i) => i)
  const group = new Float64Array(k)
  return test(statistic, observed, k * scale, arrangements, k, options, (i, random) => {
    if (random) shuffle(order, k, random)
    else if (i) nextGroup(order, k)
    for (let j = 0; j < k; j++) group[j] = pool[order[j]]
    return sum(group)
  })
}

/**
 * Test paired means by independently reversing the sign of each difference minus `mu`.
 * This requires exchangeable signs under the null. Zero differences retain both assignments.
 *
 * 对各对差值减去 `mu` 后独立翻转正负号，检验配对均值差。原假设下符号应可交换，零差值也计入两种排列。
 *
 * @param x - First measurements for at least two pairs.
 *
 * 至少两对观测的第一次测量值。
 *
 * @param y - Second measurements in matching order.
 *
 * 按对应顺序排列的第二次测量值。
 *
 * @param options - Permutation settings and null mean difference `mu` (first minus second, default 0).
 *
 * 置换设置与原假设均值差 `mu`（第一次减第二次，默认 0）。
 *
 * @returns Observed mean paired difference and the permutation test result.
 *
 * 观测配对均值差及置换检验结果。
 */
export function pairedPermutationTest(
  x: readonly number[],
  y: readonly number[],
  { mu = 0, ...options }: PermutationOptions & Pick<TTestOptions, 'mu'> = {},
): PermutationResult {
  const n = columns([x, y], 2, 2)
  vector([mu])
  const unit = squareUnit([x, y, [mu]])
  const pool = new Float64Array(2 * n)
  const statistic = meanDifference(x, y, unit, pool)
  const differences = pool.subarray(0, n)
  let scale = 0
  for (let i = 0; i < n; i++) {
    differences[i] = x[i] / unit - y[i] / unit - mu / unit
    scale += Math.abs(differences[i])
  }
  const signed = pool.subarray(n)
  return test(statistic, sum(differences), scale, 2 ** n, n, options, (i, random) => {
    for (let j = 0; j < n; j++) {
      const flip = random ? random() < 0.5 : (i >>> j) & 1
      signed[j] = flip ? -differences[j] : differences[j]
    }
    return sum(signed)
  })
}

/**
 * Test independence using Pearson’s r by permuting positions in the second column.
 *
 * 打乱第二列观测顺序，用 Pearson 相关系数 r 检验独立性。
 *
 * @param x - Nonconstant column with at least three finite values.
 *
 * 至少三个有限观测值，且须有变异。
 *
 * @param y - Nonconstant second column in matching order.
 *
 * 按相同顺序配对的第二列，须有变异。
 *
 * @param options - Permutation settings and test direction relative to zero.
 *
 * 置换设置及相对于零的检验方向。
 *
 * @returns Observed Pearson correlation and the permutation test result.
 *
 * 观测 Pearson 相关系数及置换检验结果。
 */
export function correlationPermutationTest(
  x: readonly number[],
  y: readonly number[],
  options: PermutationOptions = {},
): PermutationResult {
  const n = columns([x, y], 2, 3)
  const a = new Float64Array(x)
  const b = new Float64Array(y)
  if (a.every((v) => v === a[0]) || b.every((v) => v === b[0]))
    throw new RangeError(tx('相关检验的两列均须有变异', 'Both columns must vary for correlation.'))
  unitResidual(a, [], false)
  unitResidual(b, [], false)
  const products = a.map((v, i) => v * b[i])
  const observed = sum(products)
  let arrangements = 1
  for (let i = 2; i <= n && arrangements <= permutationDefaults.limit; i++) arrangements *= i
  const order = Uint32Array.from({ length: n }, (_, i) => i)
  return test(
    Math.min(1, Math.max(-1, observed)),
    observed,
    1,
    arrangements,
    n,
    options,
    (i, random) => {
      if (random) shuffle(order, n - 1, random)
      else {
        // Mixed-radix digits enumerate every possible sequence of Fisher–Yates choices.
        for (let j = 0; j < n; j++) order[j] = j
        for (let j = 0; j < n - 1; j++) {
          const k = j + (i % (n - j))
          i = Math.floor(i / (n - j))
          ;[order[j], order[k]] = [order[k], order[j]]
        }
      }
      for (let j = 0; j < n; j++) products[j] = a[j] * b[order[j]]
      return sum(products)
    },
  )
}
