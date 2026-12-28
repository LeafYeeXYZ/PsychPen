import type { DataRow } from '../../types'
import { tx } from '../locale'
import { encodeGroups } from './groups'

/** 只传输入模的数值列，保留原始组内次序。缺失记录按行剔除或显式保留 NaN。 */
export function latentColumns(
  rows: DataRow[],
  names: string[],
  group: string | undefined,
  fiml: boolean,
  ordered: number,
  cfa: boolean,
) {
  const valid = rows.filter(
    (r) =>
      (!group || r[group] !== undefined) &&
      (fiml ? names.some((k) => Number.isFinite(r[k])) : names.every((k) => Number.isFinite(r[k]))),
  )
  const { labels, codes } = group
    ? encodeGroups(valid, group, cfa ? 20 : 12)
    : { labels: [tx('全样本', 'Full sample')], codes: valid.map(() => 0) }
  const byGroup = labels.map(() => [] as number[])
  for (let r = 0; r < codes.length; r++) byGroup[codes[r]].push(r)
  const levels = names.slice(0, ordered).map(() => new Set<number>())
  const groups = byGroup.map((indices, g) => {
    if (indices.length <= names.length)
      throw new Error(
        tx(
          '{0} 的有效样本量须大于{1}',
          'For {0}, the valid sample size must exceed the {1}.',
          labels[g],
          cfa ? tx('题目数', 'item count') : tx('观测变量数', 'number of observed variables'),
        ),
      )
    return names.map((key, j) => {
      const col = Float64Array.from(indices, (r) => {
        const x = valid[r][key]
        return typeof x === 'number' && Number.isFinite(x) ? x : NaN
      })
      const first = col.find(Number.isFinite)
      if (first === undefined || !col.some((x) => Number.isFinite(x) && x !== first))
        throw new Error(
          tx(
            '{0} 中的 {1} 缺少有效数值或变异',
            '{1} in {0} has no valid values or no variation.',
            labels[g],
            key,
          ),
        )
      if (j < ordered) {
        const set = new Set(col)
        if (set.size > 8)
          throw new Error(
            tx(
              '有序题 {0} 超过 8 个水平，请检查题目或改用 ML / MLR',
              'Ordinal item {0} has more than 8 levels. Check the data or choose ML or MLR.',
              key,
            ),
          )
        if (g === 0) levels[j] = set
        else if (set.size !== levels[j].size || [...set].some((x) => !levels[j].has(x)))
          throw new Error(
            tx(
              '{0} 的类别在各组中不一致，请检查空类别',
              'Categories for {0} differ across groups. Check for empty categories.',
              key,
            ),
          )
      }
      return col
    })
  })
  return { groups, labels, levels: levels.map((s) => s.size) }
}
