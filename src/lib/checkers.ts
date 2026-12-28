import type { Variable } from '../types'

export function checkColumns(cols: Variable[], numeric: string[], groups: string[]) {
  const byName = new Map(cols.map((col) => [col.name, col]))
  for (const name of [...numeric, ...groups]) {
    if (!byName.has(name)) throw new Error(`变量 ${name} 不存在`)
  }
  for (const name of numeric) {
    if (byName.get(name)?.type !== '等距或等比数据')
      throw new Error(`请将 ${name} 换为等距或等比变量`)
  }
}

export function numericValue(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('变量中存在非数值数据')
  return value
}
