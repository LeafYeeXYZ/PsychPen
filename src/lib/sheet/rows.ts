export function cellText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
    return String(value)
  return JSON.stringify(value)
}

export function createSheetRows(sparse = false) {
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
  function append(cells: unknown[]) {
    if (header) {
      for (let i = 0; i < cells.length; i++) names.push(column(cells[i]))
      header = false
      return
    }
    const row: Record<string, unknown> = {}
    let populated = false
    // Excel rows can have large gaps. Dense CSV rows need no per-row key array.
    const keys = sparse ? Object.keys(cells) : undefined
    const count = keys?.length ?? cells.length
    for (let j = 0; j < count; j++) {
      const i = keys ? Number(keys[j]) : j
      const value = cells[i]
      if (value == null || value === '') continue
      while (names.length <= i) names.push(column(undefined))
      const name = names[i]
      if (name === '__proto__')
        Object.defineProperty(row, name, {
          value,
          enumerable: true,
          writable: true,
          configurable: true,
        })
      else row[name] = value
      populated = true
    }
    if (populated) result.push(row)
  }
  return { append, rows: result }
}

export function sheetRows(source: Iterable<unknown[]>) {
  const { append, rows } = createSheetRows(true)
  for (const cells of source) append(cells)
  return rows
}

export function columnNames(rows: Record<string, unknown>[]) {
  const names = new Set<string>()
  for (const row of rows) for (const key of Object.keys(row)) names.add(key)
  return [...names]
}
