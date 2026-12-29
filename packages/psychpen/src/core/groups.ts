import { tx } from '../locale.ts'

export type Observation = Record<string, string | number | null | undefined>

let collator: Intl.Collator | undefined
export function uniqueVariables(names: string[]) {
  if (names.some((name) => !name) || new Set(names).size !== names.length)
    throw new Error(tx('请选择互不重复的变量', 'Select distinct variables'))
}

/**
 * Return sorted group labels and their zero-based indices in input row order.
 * 返回排序后的分组标签和按原始行顺序排列的标签索引，索引从 0 开始。
 */
export function encodeGroups(rows: readonly Observation[], name: string, max?: number) {
  const values = rows.map((row) => row[name])
  if (values.some((v) => v == null))
    throw new Error(tx('分组变量含有缺失值', 'The grouping variable has missing values'))
  const labels = sortGroupLabels(
    new Set(values.map(String)),
    values.every((v) => typeof v === 'number'),
  )
  if (labels.length < 2)
    throw new Error(tx('{0} 至少需要两个有效水平', '{0} needs at least two valid levels', name))
  if (max && labels.length > max)
    throw new Error(
      tx(
        '{0} 最多支持 {1} 个水平，请确认选择了分类变量',
        '{0} supports up to {1} levels. Select a categorical variable',
        name,
        max,
      ),
    )
  const codes = new Map(labels.map((label, i) => [label, i]))
  return { labels, codes: values.map((v) => codes.get(String(v)) ?? -1) }
}

export function sortGroupLabels(labels: Iterable<string>, numeric: boolean) {
  return Array.from(labels).toSorted((a, b) =>
    numeric
      ? Number(a) - Number(b)
      : (collator ??= new Intl.Collator('zh-CN', { numeric: true })).compare(a, b),
  )
}
