import type { Variable } from '../types'
import { tx } from './locale'

export function checkColumns(cols: Variable[], numeric: string[], groups: string[]) {
  const byName = new Map(cols.map((col) => [col.name, col]))
  for (const name of [...numeric, ...groups]) {
    if (!byName.has(name))
      throw new Error(tx('变量 {0} 不存在', 'Variable {0} does not exist', name))
  }
  for (const name of numeric) {
    if (byName.get(name)?.type !== '等距或等比数据')
      throw new Error(
        tx('请将 {0} 换为等距或等比变量', 'Replace {0} with an interval or ratio variable', name),
      )
  }
}

export function numericValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new Error(tx('变量中存在非数值数据', 'The variable contains nonnumeric data'))
  return value
}
