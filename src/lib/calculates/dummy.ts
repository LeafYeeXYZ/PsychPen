import { dummyCode, type DummyCoding } from 'psychpen/categorical'

import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'
import { missingRule } from '../study/fields'

export function dummyValues(rows: DataRow[], col: Variable, reference?: string | number) {
  // An imputed value must never be mistaken for a recorded category.
  return dummyCode(
    rows.map((row) => {
      const value = Object.hasOwn(row, col.name) ? row[col.name] : undefined
      return missingRule(value, col) ? undefined : value
    }),
    reference,
  )
}

export function indicatorName(prefix: string, label: string) {
  const name = prefix + '_' + label
  if (name === '__proto__')
    throw new Error(tx('请更换列名前缀', 'Choose a different column prefix.'))
  return name
}

export function prepareDummy(
  cols: Variable[],
  source: Variable,
  coding?: DummyCoding,
  prefix = source.dummy?.prefix ?? source.name,
) {
  if (!coding && !source.dummy)
    throw new Error(tx('此变量尚未做虚拟编码', 'This variable has no dummy coding.'))
  if (coding) {
    if (!prefix.trim() || prefix.trim() !== prefix)
      throw new Error(
        tx('请填写不含首尾空格的列名前缀', 'Enter a prefix without leading or trailing spaces.'),
      )
    const existing = new Set(cols.filter((c) => c.dummySource !== source.name).map((c) => c.name))
    for (const label of coding.columns.keys()) {
      const name = indicatorName(prefix, label)
      if (existing.has(name))
        throw new Error(
          tx('列名「{0}」已存在，请更换前缀', '“{0}” already exists. Change the prefix.', name),
        )
    }
  }
  const dummy = coding && { reference: coding.reference, prefix }
  const columns = cols.map((col) => (col === source ? { ...col, dummy } : col))
  const summary = coding
    ? tx(
        '为「{0}」生成 {2} 列，以「{1}」为参照组，列名前缀为「{3}_」。缺失值保留为空白。',
        'Use “{1}” as the reference for “{0}”. Create {2} columns starting with “{3}_”. Missing values stay blank.',
        source.name,
        coding.reference,
        coding.columns.size,
        prefix,
      ) +
      (source.dummy
        ? tx('将替换该变量已有的虚拟编码。', ' This replaces its current dummy coding.')
        : '')
    : tx(
        '移除「{0}」的虚拟变量列，保留源变量。',
        'Remove the dummy columns for “{0}” and keep the source.',
        source.name,
      )
  return { columns, summary }
}
