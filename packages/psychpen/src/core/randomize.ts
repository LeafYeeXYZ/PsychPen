import { tx } from '../locale.ts'
import { seedValue } from '../validation.ts'

/**
 * Draw a sample or assign all eligible rows to 2–100 nonempty groups.
 *
 * 抽取样本，或将所有有效行分配到 2 至 100 个非空组。
 */
export type RandomPlan =
  | {
      /**
       * Draw rows in proportion to stratum sizes.
       *
       * 按各层人数比例抽样。
       */
      kind: 'sample'
      /**
       * Total draws, from 1 to 1,000,000.
       *
       * 总抽取次数，取 1 至 1,000,000 之间的整数。
       */
      size: number
      /**
       * Allow repeated draws of the same row.
       *
       * 是否允许同一行被重复抽取。
       */
      replacement: boolean
    }
  | {
      /**
       * Make group sizes differ by at most one overall and within each stratum.
       *
       * 总体和各层内的组间人数均至多相差 1。
       */
      kind: 'equal'
      /**
       * Number of groups.
       *
       * 组数。
       */
      groups: number
    }
  | {
      /**
       * Specify exact counts or relative sizes.
       *
       * 指定各组人数或比例。
       */
      kind: 'counts' | 'ratios'
      /**
       * Positive integers summing to the eligible row count, or positive finite weights in group order.
       *
       * 按组号排列的正整数人数（合计须等于有效行数）或有限正权重。
       */
      values: number[]
    }

/**
 * Row-level assignments and allocation totals.
 *
 * 每行的抽样或分组结果及汇总。
 */
export interface RandomAllocation {
  /**
   * Draw count (including zero) or one-based group number, in input order. Excluded rows take `undefined`.
   *
   * 按输入顺序记录抽中次数（含 0）或从 1 开始的组号。排除行取 `undefined`。
   */
  values: (number | undefined)[]
  /**
   * Zero-based row indices in draw order, including repeats. Empty for grouping.
   *
   * 按抽样顺序排列的行索引，从 0 开始，保留重复抽取。分组时为空。
   */
  draws: number[]
  /**
   * Total draws in a single-element array or counts in group order.
   *
   * 抽样时只含总抽取次数，分组时按组号列出人数。
   */
  totals: number[]
  /**
   * Strata in order of first appearance.
   *
   * 按首次出现顺序列出各层。
   */
  strata: {
    /**
     * Original stratum label.
     *
     * 分层变量原值。
     */
    level: string | number
    /**
     * Eligible rows in the stratum.
     *
     * 该层有效行数。
     */
    size: number
    /**
     * Draws or group counts within this stratum, in the order of `totals`.
     *
     * 该层抽取次数或各组人数，顺序与 `totals` 相同。
     */
    totals: number[]
  }[]
}

type PickIndex = (size: number) => number

function picker(seed: number): PickIndex {
  let state = seedValue(seed)
  return (size) => {
    // Mix successive counters (MurmurHash3 finalizer) so nearby seeds give distinct shuffles.
    // Discard the incomplete block to avoid bias for sizes that do not divide 2^32.
    const block = Math.floor(4294967296 / size)
    let index
    do {
      state = (state + 0x9e3779b9) >>> 0
      let x = Math.imul(state ^ (state >>> 16), 0x85ebca6b)
      x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
      index = Math.floor(((x ^ (x >>> 16)) >>> 0) / block)
    } while (index >= size)
    return index
  }
}

function shuffle(indices: number[], pick: PickIndex) {
  for (let i = indices.length - 1; i > 0; i--) {
    const j = pick(i + 1)
    ;[indices[i], indices[j]] = [indices[j], indices[i]]
  }
}

// Compare remainders in common decimal units. Dividing first can break exact
// ties, e.g. the fractional parts of 1/3 and 4/3 in floating-point arithmetic.
function integerWeights(weights: number[]) {
  if (weights.every(Number.isSafeInteger)) return weights.map(BigInt)
  const terms = weights.map((w) => {
    const [coefficient, exponent] = w.toExponential().split('e')
    const digits = coefficient.replace('.', '')
    return { value: BigInt(digits), scale: Number(exponent) + 1 - digits.length }
  })
  const min = Math.min(...terms.map((term) => term.scale))
  return terms.map(({ value, scale }) => value * 10n ** BigInt(scale - min))
}

function proportional(n: number, weights: number[], pick: PickIndex) {
  const units = integerWeights(weights)
  const sum = units.reduce((a, b) => a + b, 0n)
  const shares = units.map((w) => BigInt(n) * w)
  const totals = shares.map((x) => Number(x / sum))
  const extra = n - totals.reduce((a, b) => a + b, 0)
  if (extra) {
    const order = weights.map((_, i) => i)
    shuffle(order, pick)
    const remainder = shares.map((x) => x % sum)
    order.sort((a, b) => Number(remainder[b] - remainder[a]))
    for (let i = 0; i < extra; i++) totals[order[i]]++
  }
  return totals
}

function groups(plan: RandomPlan) {
  if (plan.kind === 'sample') {
    if (
      !Number.isInteger(plan.size) ||
      plan.size < 1 ||
      plan.size > 1_000_000 ||
      typeof plan.replacement !== 'boolean'
    )
      throw new RangeError(
        tx(
          '请指定是否放回，抽取次数须为 1 至 100 万的整数',
          'Choose a replacement policy and enter 1–1,000,000 draws.',
        ),
      )
    return 1
  }
  const k =
    plan.kind === 'equal'
      ? plan.groups
      : (plan.kind === 'counts' || plan.kind === 'ratios') && Array.isArray(plan.values)
        ? plan.values.length
        : 0
  if (!Number.isInteger(k) || k < 2 || k > 100)
    throw new RangeError(tx('组数须为 2 至 100 之间的整数', 'Use 2–100 groups.'))
  return k
}

type Strata = RandomAllocation['strata']

function assignGroups(
  strata: Strata,
  n: number,
  plan: Exclude<RandomPlan, { kind: 'sample' }>,
  pick: PickIndex,
) {
  const weights = plan.kind === 'equal' ? Array<number>(plan.groups).fill(1) : [...plan.values]
  if (plan.kind === 'counts') {
    if (
      weights.some((x) => !Number.isInteger(x) || x <= 0) ||
      weights.reduce((a, b) => a + b, 0) !== n
    )
      throw new RangeError(
        tx(
          '各组人数须为正整数，合计应为 {0}',
          'Group sizes must be positive integers summing to {0}.',
          n,
        ),
      )
  }
  if (weights.some((x) => !Number.isFinite(x) || x <= 0))
    throw new RangeError(
      tx('各组比例须为有限正数', 'Group weights must be positive finite numbers.'),
    )
  const totals = plan.kind === 'counts' ? weights : proportional(n, weights, pick)
  if (totals.includes(0))
    throw new RangeError(
      tx(
        '分配后存在空组，请减少组数或调整比例',
        'An allocation would leave a group empty. Reduce the group count or adjust the weights.',
      ),
    )
  // Avoid making the same neighboring strata exchange extra places on every run.
  const order = strata.map((_, i) => i)
  shuffle(order, pick)
  if (weights.every((w) => w === weights[0])) {
    // Cycle through shuffled groups, giving the last partial cycle to the larger groups.
    const labels = totals.map((_, i) => i)
    shuffle(labels, pick)
    labels.sort((a, b) => totals[b] - totals[a])
    let cursor = 0
    for (const i of order) {
      const row = strata[i]
      row.totals = Array<number>(labels.length).fill(Math.floor(row.size / labels.length))
      for (let j = 0; j < row.size % labels.length; j++)
        row.totals[labels[cursor++ % labels.length]]++
    }
  } else
    balance(
      order.map((i) => strata[i]),
      totals,
      n,
      pick,
    )
  return totals
}

function balance(strata: Strata, totals: number[], n: number, pick: PickIndex) {
  const m = strata.length,
    k = totals.length
  const residual = new Float64Array(m * k)
  const edges = Array.from({ length: m + k }, () => [] as number[])
  for (let i = 0; i < m; i++) {
    const row = strata[i]
    for (let j = 0; j < k; j++) {
      const id = i * k + j,
        scaled = row.size * totals[j]
      if (Number.isSafeInteger(scaled)) {
        row.totals.push(Math.floor(scaled / n))
        residual[id] = scaled % n
      } else {
        const exact = BigInt(row.size) * BigInt(totals[j])
        row.totals.push(Number(exact / BigInt(n)))
        residual[id] = Number(exact % BigInt(n))
      }
      if (residual[id]) {
        edges[i].push(id)
        edges[m + j].push(id)
      }
    }
  }

  // Fractional cells form edges between strata and groups. Both margins are integral,
  // so every active vertex has at least two edges and a non-backtracking walk finds a cycle.
  function next(vertex: number, previous: number | undefined) {
    const list = edges[vertex]
    while (list.length) {
      const last = list.length - 1
      const i = list[last] === previous ? last - 1 : last
      const id = list[i]
      if (residual[id]) return id
      list[i] = list[last]
      list.pop()
    }
  }
  const seen = new Int32Array(m + k).fill(-1)
  const path: number[] = [],
    vertices: number[] = []
  for (let start = 0; start < m; start++) {
    while (edges[start].length) {
      let v = start
      while (seen[v] < 0) {
        const id = next(v, path.at(-1))
        if (id === undefined) break
        seen[v] = path.length
        vertices.push(v)
        path.push(id)
        v = v < m ? m + (id % k) : Math.floor(id / k)
      }
      if (!path.length) break
      // Move to a rounding boundary in one of two directions, preserving each cell's
      // expectation. Alternating signs preserve both margins exactly.
      const first = seen[v]
      let plus = n,
        minus = n
      for (let t = first; t < path.length; t++) {
        const r = residual[path[t]]
        plus = Math.min(plus, t % 2 ? r : n - r)
        minus = Math.min(minus, t % 2 ? n - r : r)
      }
      const delta = pick(plus + minus) < minus ? plus : -minus
      for (let t = first; t < path.length; t++) {
        const id = path[t]
        residual[id] += t % 2 ? -delta : delta
        if (residual[id] === n) {
          strata[Math.floor(id / k)].totals[id % k]++
          residual[id] = 0
        }
      }
      for (const vertex of vertices) seen[vertex] = -1
      path.length = vertices.length = 0
    }
  }
}

/**
 * Sample rows proportionally by stratum or assign them to groups. Largest remainders determine
 * stratum sample sizes and overall group sizes, with ties broken at random. Equal weights balance
 * groups within each stratum and overall. For unequal weights or counts, each stratum receives
 * the floor or ceiling of its proportional share of each final group total.
 *
 * 按层比例抽样或随机分组。各层抽样量和各组总人数按最大余额法分配，余数相同则随机决定。
 * 等分或等权重时，整体和各层内组间人数均至多相差 1。人数或权重不等时，
 * 每层各组人数按该组最终总人数及该层占比向下或向上取整。
 *
 * @param strata - One label per row. Use a constant for simple randomization. Blank strings
 * and `undefined` exclude rows. Numbers and strings are distinct labels.
 *
 * 每行一个分层值。不分层时传入同一常数。空白字符串和 `undefined` 所在行不参与分配，数值和文本分开处理。
 * @param plan - Sampling or grouping settings.
 *
 * 抽样或分组设置。
 * @param seed - Integer from 0 to 2,147,483,647. Keep the same row order to reproduce the result.
 *
 * 取 0 至 2,147,483,647 之间的整数。复现结果时须保持行序不变。
 * @returns Assignments in input order, draw indices and totals.
 *
 * 按原行序排列的结果、抽样行索引及汇总。
 * @throws For invalid settings, nonfinite labels, no eligible rows, oversampling without replacement,
 * empty groups, more than 100,000 strata or more than 1,000,000 stratum–group cells.
 *
 * 设置无效、分层值非有限、没有有效行、无放回抽样量超过有效行数、出现空组、
 * 层数超过 100,000 或层数与组数的乘积超过 1,000,000 时抛出错误。
 */
export function randomizeRows(
  strata: readonly (string | number | undefined)[],
  plan: RandomPlan,
  seed: number,
): RandomAllocation {
  const pick = picker(seed),
    k = groups(plan)
  const buckets = new Map<string | number, number[]>()
  let n = 0
  for (let i = 0; i < strata.length; i++) {
    const level = strata[i]
    if (level === undefined || (typeof level === 'string' && !level.trim())) continue
    if (typeof level !== 'string' && !Number.isFinite(level))
      throw new RangeError(
        tx('分层值须为文本或有限数值', 'Use text or finite numeric stratum labels.'),
      )
    let rows = buckets.get(level)
    if (!rows) {
      if (buckets.size >= 100_000 || (buckets.size + 1) * k > 1_000_000)
        throw new RangeError(
          tx(
            '层数不得超过 10 万，层数与组数的乘积不得超过 100 万',
            'Use at most 100,000 strata and 1,000,000 stratum–group cells.',
          ),
        )
      rows = []
      buckets.set(level, rows)
    }
    rows.push(i)
    n++
  }
  if (!n) throw new RangeError(tx('没有可用的行', 'No eligible rows.'))
  const levels: Strata = Array.from(buckets, ([level, rows]) => ({
    level,
    size: rows.length,
    totals: [],
  }))
  const values = Array<number | undefined>(strata.length).fill(undefined)
  const draws: number[] = []
  if (plan.kind === 'sample') {
    if (!plan.replacement && plan.size > n)
      throw new RangeError(
        tx('无放回抽样最多可抽取 {0} 行', 'At most {0} rows can be drawn without replacement.', n),
      )
    const sizes = proportional(
      plan.size,
      levels.map((l) => l.size),
      pick,
    )
    let i = 0
    for (const rows of buckets.values()) {
      const size = sizes[i]
      levels[i++].totals.push(size)
      for (const row of rows) values[row] = 0
      for (let j = 0; j < size; j++) {
        const index = pick(plan.replacement ? rows.length : rows.length - j)
        const row = rows[index]
        values[row] = (values[row] ?? 0) + 1
        draws.push(row)
        if (!plan.replacement) rows[index] = rows[rows.length - j - 1]
      }
    }
    if (levels.length > 1) shuffle(draws, pick)
    return { values, draws, totals: [plan.size], strata: levels }
  }
  const totals = assignGroups(levels, n, plan, pick)
  let i = 0
  for (const rows of buckets.values()) {
    shuffle(rows, pick)
    let index = 0
    for (const [group, count] of levels[i++].totals.entries())
      for (let j = 0; j < count; j++) values[rows[index++]] = group + 1
  }
  return { values, draws, totals, strata: levels }
}
