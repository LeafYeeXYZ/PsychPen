export function jsonValue(_key: string, value: unknown) {
  return typeof value === 'bigint' ? String(value) : value
}

export function cellText(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean')
    return String(value)
  return JSON.stringify(value, jsonValue)
}

export function createSheetRows(sparse = false) {
  const result: Record<string, unknown>[] = []
  let names: string[] | undefined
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
  function append(cells: unknown[]) {
    if (!names) {
      // Preserve gaps in sparse Excel headers until a cell uses the column.
      names = cells.map(column)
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
      const name = (names[i] ??= column(undefined))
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
  function table() {
    const header = names?.filter(Boolean) ?? []
    // Row-only exports infer keys from records. Keep the header on just the first row.
    const first = result[0]
    if (first)
      result[0] = Object.fromEntries(
        header.map((name) => [name, Object.hasOwn(first, name) ? first[name] : undefined]),
      )
    return { rows: result, header }
  }
  return { append, table }
}

export function sheetRows(source: Iterable<unknown[]>) {
  const { append, table } = createSheetRows(true)
  for (const cells of source) append(cells)
  return table()
}

export function columnNames(rows: readonly Record<string, unknown>[]) {
  const names = new Set<string>()
  for (const row of rows) for (const key of Object.keys(row)) names.add(key)
  return [...names]
}
