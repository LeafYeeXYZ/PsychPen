import { tx } from '../../locale.ts'
import { checkGroupCount, type Observation, sortGroupLabels } from '../groups.ts'

/**
 * Group the selected columns without reordering rows within groups. FIML keeps
 * partial rows with `NaN` for missing values. Otherwise, only complete rows remain.
 *
 * 按组提取指定列，保留组内行序。FIML 保留部分缺失的行，以 `NaN` 标记缺失值。
 * 其他情况下仅保留完整行。
 */
export function latentColumns(
  rows: readonly Observation[],
  names: string[],
  group: string | undefined,
  fiml: boolean,
  ordered: number,
  cfa: boolean,
) {
  function valid(r: Observation) {
    if (fiml) {
      for (const key of names) if (Number.isFinite(r[key])) return true
      return false
    }
    for (const key of names) if (!Number.isFinite(r[key])) return false
    return true
  }
  let labels: string[]
  let byGroup: Observation[][]
  if (group) {
    const samples = new Map<string, Observation[]>()
    let numeric = true
    for (const row of rows) {
      const value = row[group]
      if (value == null || !valid(row)) continue
      if (typeof value !== 'number') numeric = false
      const key = String(value)
      const sample = samples.get(key)
      if (sample) sample.push(row)
      else samples.set(key, [row])
    }
    checkGroupCount(group, samples.size, cfa ? 20 : 12)
    labels = sortGroupLabels(samples.keys(), numeric)
    byGroup = labels.map((label) => samples.get(label) ?? [])
  } else {
    labels = [tx('全样本', 'Full sample')]
    byGroup = [rows.filter(valid)]
  }
  const levels = names.slice(0, ordered).map(() => new Set<number>())
  const groups = byGroup.map((sample, g) => {
    if (sample.length <= names.length)
      throw new Error(
        tx(
          '{0} 的有效样本量须大于{1}',
          'For {0}, the valid sample size must exceed the {1}.',
          labels[g],
          cfa ? tx('题目数', 'item count') : tx('观测变量数', 'number of observed variables'),
        ),
      )
    return names.map((key, j) => {
      const col = new Float64Array(sample.length)
      let first: number | undefined,
        varied = false
      for (let i = 0; i < sample.length; i++) {
        const x = sample[i][key]
        if (typeof x === 'number' && Number.isFinite(x)) {
          col[i] = x
          first ??= x
          if (x !== first) varied = true
        } else col[i] = NaN
      }
      if (!varied)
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
