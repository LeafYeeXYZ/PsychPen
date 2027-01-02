import { tx } from '../locale.ts'
import type { Group } from '../validation.ts'

/**
 * One row keyed by column name. Use `null` or `undefined` for missing values.
 *
 * 以列名为键的一行观测数据。缺失值用 `null` 或 `undefined` 表示。
 */
export type Observation = Record<string, string | number | null | undefined>

let collator: Intl.Collator | undefined
/**
 * Reject empty or repeated variable names.
 *
 * 检查变量名，名称为空或重复时抛出异常。
 *
 * @param names - Column names to check. Matching is case-sensitive.
 *
 * 待检查的列名，区分大小写。
 */
export function uniqueVariables(names: string[]) {
  if (names.some((name) => !name) || new Set(names).size !== names.length)
    throw new Error(tx('请选择互不重复的变量', 'Select distinct variables'))
}

/**
 * Return sorted group labels and their zero-based indices in input row order.
 *
 * 返回排序后的分组标签和按原始行顺序排列的标签索引，索引从 0 开始。
 *
 * @param rows - One record per observation. The grouping column must have at least two levels and no missing values.
 *
 * 每条记录对应一个观测。分组列至少有两个水平，不能含缺失值。
 *
 * @param name - Grouping column name. Groups sort by numeric value if every entry is a number.
 *
 * 分组列名。整列均为数值时按数值大小排序。
 *
 * @param max - Maximum number of groups. Omit for no upper limit.
 *
 * 允许的最多组数，省略时不设上限。
 */
export function encodeGroups(rows: readonly Observation[], name: string, max?: number) {
  const values = rows.map((row) => row[name])
  if (values.some((v) => v == null))
    throw new Error(tx('分组变量含有缺失值', 'The grouping variable has missing values'))
  const labels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  checkGroupCount(name, labels.length, max)
  const codes = new Map(labels.map((label, i) => [label, i]))
  return { labels, codes: values.map((v) => codes.get(String(v)) ?? -1) }
}

export function checkGroupCount(name: string, count: number, max?: number) {
  if (count < 2)
    throw new Error(tx('{0} 至少需要两个有效水平', '{0} needs at least two valid levels', name))
  if (max && count > max)
    throw new Error(
      tx(
        '{0} 最多支持 {1} 个水平，请确认选择了分类变量',
        '{0} supports up to {1} levels. Select a categorical variable',
        name,
        max,
      ),
    )
}

/**
 * Sort labels by numeric value or by Chinese collation with embedded numbers in numeric order.
 *
 * 按数值大小或中文排序规则排列标签。文本中的数字按数值大小排序。
 *
 * @param labels - Group names to copy and sort. Repeated labels are retained.
 *
 * 待复制并排序的组名，保留重复标签。
 *
 * @param numeric - Set to `true` for numeric strings or `false` for text labels.
 *
 * 按数值排序时设为 `true`，按文本排序时设为 `false`。
 */
export function sortGroupLabels(labels: Iterable<string>, numeric: boolean) {
  return ordered(Array.from(labels), numeric)
}

export function sortedLevels(labels: readonly Group[]) {
  const levels = Array.from(new Set(labels))
  return ordered(
    levels,
    levels.every((label) => typeof label === 'number'),
  )
}

function ordered<T extends Group>(labels: T[], numeric: boolean) {
  return labels.toSorted((a, b) =>
    numeric
      ? Number(a) - Number(b)
      : (collator ??= new Intl.Collator('zh-CN', { numeric: true })).compare(String(a), String(b)),
  )
}
