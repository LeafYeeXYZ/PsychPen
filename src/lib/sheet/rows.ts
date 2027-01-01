export function cellText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
    return String(value)
  return JSON.stringify(value)
}

// Sparse worksheets can have large gaps. Never allocate a rectangle from their dimensions.
export function sheetRows(rows: Iterable<unknown[]>) {
  const result: Record<string, unknown>[] = []
  const names: string[] = []
  const next = new Map<string, number>()
  function column(value: unknown) {
    const base = cellText(value) || '__EMPTY'
    let name = base
    let suffix = next.get(base) ?? 0
    while (next.has(name)) name = base + '_' + ++suffix
    next.set(base, suffix)
    next.set(name, 0)
    return name
  }
  let header = true
  for (const cells of rows) {
    if (header) {
      for (let i = 0; i < cells.length; i++) names.push(column(cells[i]))
      header = false
      continue
    }
    const entries: [string, unknown][] = []
    for (const key of Object.keys(cells)) {
      const i = Number(key)
      const value = cells[i]
      if (value == null || value === '') continue
      while (names.length <= i) names.push(column(undefined))
      entries.push([names[i], value])
    }
    if (entries.length) result.push(Object.fromEntries(entries))
  }
  return result
}

export function columnNames(rows: Record<string, unknown>[]) {
  const names = new Set<string>()
  for (const row of rows) for (const key of Object.keys(row)) names.add(key)
  return [...names]
}
