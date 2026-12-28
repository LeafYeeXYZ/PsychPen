import type { DataRow } from '../../types'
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
    : { labels: ['全样本'], codes: valid.map(() => 0) }
  const byGroup = labels.map(() => [] as number[])
  for (let r = 0; r < codes.length; r++) byGroup[codes[r]].push(r)
  const levels = names.slice(0, ordered).map(() => new Set<number>())
  const groups = byGroup.map((indices, g) => {
    if (indices.length <= names.length)
      throw new Error(labels[g] + ' 的有效样本量须大于' + (cfa ? '题目数' : '观测变量数'))
    return names.map((key, j) => {
      const col = Float64Array.from(indices, (r) => {
        const x = valid[r][key]
        return typeof x === 'number' && Number.isFinite(x) ? x : NaN
      })
      const first = col.find(Number.isFinite)
      if (first === undefined || !col.some((x) => Number.isFinite(x) && x !== first))
        throw new Error(labels[g] + ' 中的 ' + key + ' 缺少有效数值或变异')
      if (j < ordered) {
        const set = new Set(col)
        if (set.size > 8)
          throw new Error('有序题 ' + key + ' 超过 8 个水平，请检查题目或改用 ML / MLR')
        if (g === 0) levels[j] = set
        else if (set.size !== levels[j].size || [...set].some((x) => !levels[j].has(x)))
          throw new Error(key + ' 的类别在各组中不一致，请检查空类别')
      }
      return col
    })
  })
  return { groups, labels, levels: levels.map((s) => s.size) }
}
