import { tx } from './locale.ts'

export function vector(values: readonly number[], min = 1) {
  if (values.length < min)
    throw new RangeError(
      tx('每列至少需要 {0} 个值', 'Each column requires at least {0} values', min),
    )
  let i = 0
  for (; i + 3 < values.length; i += 4) {
    if (
      !Number.isFinite(values[i]) ||
      !Number.isFinite(values[i + 1]) ||
      !Number.isFinite(values[i + 2]) ||
      !Number.isFinite(values[i + 3])
    )
      invalidValue()
  }
  for (; i < values.length; i++) if (!Number.isFinite(values[i])) invalidValue()
}

export function invalidValue(): never {
  throw new TypeError(tx('请传入有限数值', 'Expected finite numeric values'))
}

/**
 * Validate equal-length columns of finite values and return the row count.
 *
 * 检查各列是否等长且数值均有限，返回行数。
 */
export function columns(data: readonly (readonly number[])[], minColumns = 1, minRows = 1) {
  if (data.length < minColumns)
    throw new RangeError(tx('至少需要 {0} 列数据', 'Expected at least {0} columns', minColumns))
  const n = data[0].length
  for (const column of data) {
    if (column.length !== n)
      throw new RangeError(tx('各列行数须相同', 'Columns must have the same length'))
    vector(column, minRows)
  }
  return n
}

function countSum(counts: number[]) {
  let n = 0
  for (const v of counts) {
    if (!Number.isSafeInteger(v) || v < 0)
      throw new RangeError(
        tx('频数列只能包含非负整数', 'Frequencies must be nonnegative integers.'),
      )
    n += v
  }
  return n
}

function validTotal(n: number) {
  if (!Number.isSafeInteger(n) || !n)
    throw new RangeError(
      tx('总频数必须是有效的正整数', 'The total frequency must be a positive integer.'),
    )
  return n
}

/**
 * Sum frequencies and check that the total is a positive safe integer.
 *
 * 汇总频数并检查总频数是否为正的安全整数。
 *
 * @param counts - Nonnegative integer counts with at least one positive value.
 *
 * 各项频数须为非负整数，且至少一项大于零。
 */
export function countTotal(counts: number[]) {
  return validTotal(countSum(counts))
}

export function tableTotal(counts: number[][]) {
  columns(counts, 2, 2)
  let n = 0
  for (const row of counts) n += countSum(row)
  return validTotal(n)
}

export function checkAlpha(alpha: number) {
  if (!(alpha > 0 && alpha < 1))
    throw new RangeError(
      tx('显著性水平须大于 0 且小于 1', 'The significance level must lie strictly between 0 and 1'),
    )
}

/**
 * Group label for one observation. Use nonempty strings or finite numbers.
 *
 * 单条观测的组别标签，取非空字符串或有限数值。
 */
export type Group = string | number

/**
 * Assign zero-based codes in the supplied order or by first appearance.
 *
 * 按指定顺序或首次出现的顺序从 0 开始编码。
 */
export function groupCodes(labels: readonly Group[], n: number, order?: readonly Group[]) {
  if (labels.length !== n)
    throw new RangeError(tx('每行须有一个组别', 'Supply one group label per observation'))
  const levels = order ? [...order] : [...new Set(labels)]
  const index = new Map(levels.map((v, i) => [v, i]))
  if (
    levels.length < 2 ||
    index.size !== levels.length ||
    (order && index.size !== new Set(labels).size) ||
    levels.some((v) => (typeof v === 'string' ? !v.length : !Number.isFinite(v)))
  )
    throw new RangeError(
      tx('至少需要两个有效且不同的组别', 'Provide at least two distinct group labels'),
    )
  const codes = labels.map((label) => {
    const id = index.get(label)
    if (id === undefined)
      throw new RangeError(tx('组别与观测数据不一致', 'Levels must match observed groups'))
    return id
  })
  return { levels, codes }
}

export function checkpoint() {
  return Promise.resolve()
}

export function seedValue(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new RangeError(
      tx('随机种子须为 0 至 2147483647 的整数', 'Use an integer seed between 0 and 2147483647'),
    )
  return seed
}

export function checkBootstrap(B: number, seed: number) {
  seedValue(seed)
  if (!Number.isInteger(B) || B < 100 || B > 100000)
    throw new RangeError(tx('重抽样次数应为 100 至 100000', 'Use 100–100,000 bootstrap samples'))
}

export function isMatrix(data: number[] | number[][]): data is number[][] {
  return Array.isArray(data[0])
}

export function choice(value: string, allowed: readonly string[]) {
  if (!allowed.includes(value))
    throw new RangeError(tx('请从 {0} 中选择', 'Choose one of {0}', allowed.join(', ')))
}
