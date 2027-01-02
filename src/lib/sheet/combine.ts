import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'
import { missingRule, type Field } from '../study/fields'

export interface Batch {
  name: string
  rows: DataRow[]
  cols: Variable[]
  fields?: Field[]
  large?: boolean
}

export type Combination =
  | { kind: 'merge'; current: Batch; incoming: Batch; left: string; right: string }
  | { kind: 'append'; batches: Batch[]; id: string; source: boolean }

function read(row: DataRow, name: string) {
  return Object.hasOwn(row, name) ? row[name] : undefined
}

function identifier(batch: Pick<Batch, 'cols'>, name: string) {
  const col = batch.cols.find((c) => c.name === name && !c.derived)
  if (!col) throw new Error(tx('找不到 ID 列 {0}', 'ID column {0} not found', name))
  return (row: DataRow) => {
    const value = read(row, name)
    return missingRule(value, col) || !String(value).trim() ? undefined : String(value)
  }
}

function available(name: string, used: Set<string>) {
  let next = name
  for (let i = 2; used.has(next); i++) next = name + '_' + i
  used.add(next)
  return next
}

function sourceColumns(batch: Batch) {
  // The previous scoring rules no longer apply once the combined table becomes the source.
  return batch.cols
    .filter((col) => !col.derived)
    .map(({ scored: _score, reversed: _reverse, ...col }) => col)
}

function sample(names: Iterable<string>) {
  const items: string[] = []
  for (const name of names) {
    if (items.length === 6) return items.join(tx('、', ', ')) + '…'
    items.push(name)
  }
  return items.join(tx('、', ', '))
}

function merge({ current, incoming, left, right }: Extract<Combination, { kind: 'merge' }>) {
  const fromLeft = identifier(current, left)
  const fromRight = identifier(incoming, right)
  const lookup = new Map<string, DataRow>()
  const repeated = new Set<string>()
  let missing = 0
  for (const row of incoming.rows) {
    const key = fromRight(row)
    if (key === undefined) missing++
    else if (lookup.has(key)) repeated.add(key)
    else lookup.set(key, row)
  }
  if (missing || repeated.size)
    throw new Error(
      tx(
        '新表的 ID 必须唯一且完整。缺失 {0} 行，重复 ID {1} 个。{2}',
        'The new table needs unique, complete IDs. Missing rows: {0}. Duplicate IDs: {1}. {2}',
        missing,
        repeated.size,
        sample(repeated),
      ),
    )
  const names = new Set(current.cols.map((c) => c.name))
  const used = new Set([...names, ...incoming.cols.map((c) => c.name)])
  const columns = incoming.cols.filter((c) => c.name !== right)
  if (!columns.length)
    throw new Error(tx('新表中只有 ID 列', 'The new table contains only the ID column.'))
  const renamed = new Map<string, string>()
  for (const { name } of columns) if (names.has(name)) renamed.set(name, available(name, used))
  const cols = [
    ...sourceColumns(current),
    ...columns.map(({ name }) => ({ name: renamed.get(name) ?? name })),
  ]
  const fields = [
    ...(current.fields?.filter((f) => names.has(f.name)) ?? []),
    ...(incoming.fields
      ?.filter((f) => f.name !== right)
      .map((f) => ({ ...f, name: renamed.get(f.name) ?? f.name })) ?? []),
  ]
  const seen = new Set<string>()
  const unmatched = new Set<string>()
  let matched = 0
  const rows = current.rows.map((row) => {
    const key = fromLeft(row)
    if (key === undefined) missing++
    else if (seen.has(key)) repeated.add(key)
    else seen.add(key)
    const other = key === undefined ? undefined : lookup.get(key)
    if (other) matched++
    else if (key !== undefined) unmatched.add(key)
    return {
      ...row,
      ...Object.fromEntries(
        columns.map(({ name }) => [renamed.get(name) ?? name, other && read(other, name)]),
      ),
    }
  })
  if (!matched)
    throw new Error(
      tx(
        '没有匹配的 ID，请核对两表的列和取值。',
        'No matching IDs. Check the columns and their values.',
      ),
    )
  const unused = new Set(lookup.keys())
  for (const key of seen) unused.delete(key)
  const summary = tx(
    '匹配 {0} 行，当前表未匹配 {1} 行，新表未使用 {2} 行。',
    'Matched rows: {0}. Unmatched current rows: {1}. Unused new rows: {2}.',
    matched,
    rows.length - matched,
    unused.size,
  )
  const notes: string[] = []
  if (missing)
    notes.push(
      tx(
        '当前表另有 {0} 行 ID 缺失，计入未匹配。',
        'Unmatched rows include {0} missing IDs.',
        missing,
      ),
    )
  if (unmatched.size)
    notes.push(
      tx(
        '当前表未匹配的 ID 有 {0}。',
        'Unmatched IDs in the current table include {0}.',
        sample(unmatched),
      ),
    )
  if (unused.size)
    notes.push(
      tx('新表未使用的 ID 有 {0}。', 'Unused IDs in the new table include {0}.', sample(unused)),
    )
  if (repeated.size)
    notes.push(
      tx(
        '当前表有 {0} 个重复 ID，各行匹配同一条记录。{1}',
        'Repeated IDs in the current table: {0}. Each repetition uses the same match. {1}',
        repeated.size,
        sample(repeated),
      ),
    )
  if (renamed.size)
    notes.push(
      tx(
        '重名列已改名：{0}',
        'Renamed conflicting columns: {0}',
        [...renamed].map(([a, b]) => a + ' → ' + b).join(tx('、', ', ')),
      ),
    )
  return { sheet: { rows, cols, fields, large: current.large || incoming.large }, summary, notes }
}

function append({ batches, id, source }: Extract<Combination, { kind: 'append' }>) {
  if (batches.length < 2) throw new Error(tx('请至少选择两个文件', 'Select at least two files.'))
  const cols = sourceColumns(batches[0])
  const names = new Set(cols.map((c) => c.name))
  const derived = new Set(batches[0].cols.filter((c) => c.derived).map((c) => c.name))
  const fields = new Map(
    batches[0].fields
      ?.filter((f) => names.has(f.name) || derived.has(f.name))
      .map((f) => [f.name, f]),
  )
  const conflicts = new Set<string>()
  const numeric = new Set<string>()
  const text = new Set<string>()
  const incomplete = new Set<string>()
  const labels = new Set<string>()
  const notes: string[] = []
  const seen = new Set<string>()
  const repeated = new Set<string>()
  let missing = 0
  for (const [i, batch] of batches.entries()) {
    const incoming = new Map(batch.fields?.map((f) => [f.name, f]))
    const included = new Set<string>()
    for (const { name, derived: skip } of batch.cols) {
      if (skip) continue
      if (derived.has(name))
        throw new Error(
          tx(
            '列 {0} 与当前子变量重名，请先改名。',
            'Rename {0} first. A derived column already uses this name.',
            name,
          ),
        )
      included.add(name)
      const field = incoming.get(name)
      if (!names.has(name)) {
        names.add(name)
        cols.push({ name })
        incomplete.add(name)
        if (field) fields.set(name, field)
      } else if (i && field) {
        const first = fields.get(name)
        if (
          (['label', 'scale', 'codes', 'range', 'values'] as const).some(
            (k) =>
              field[k] !== undefined && JSON.stringify(field[k]) !== JSON.stringify(first?.[k]),
          )
        )
          conflicts.add(name)
      }
    }
    for (const name of names) if (!included.has(name)) incomplete.add(name)
    const getId = id && included.has(id) ? identifier({ cols }, id) : undefined
    for (const row of batch.rows) {
      if (id) {
        const key = getId?.(row)
        if (key === undefined) missing++
        else if (seen.has(key)) repeated.add(key)
        else seen.add(key)
      }
      for (const [name, value] of Object.entries(row)) {
        if (typeof value === 'number') numeric.add(name)
        else if (typeof value === 'string') text.add(name)
      }
    }
  }
  const mixed = [...numeric].filter((name) => text.has(name))
  if (id)
    notes.push(
      tx(
        'ID 缺失 {0} 行，重复 ID {1} 个，保留所有行。{2}',
        'Missing ID rows: {0}. Repeated IDs: {1}. All rows are kept. {2}',
        missing,
        repeated.size,
        sample(repeated),
      ),
    )
  if (incomplete.size)
    notes.push(
      tx(
        '部分表缺少以下列，相应位置留空：{0}',
        'Columns absent in some tables are left blank there: {0}',
        sample(incomplete),
      ),
    )
  if (mixed.length)
    notes.push(
      tx(
        '数值与文本混合，按分类变量处理：{0}',
        'Mixed numbers and text are treated as categorical: {0}',
        sample(mixed),
      ),
    )
  if (conflicts.size)
    notes.push(
      tx(
        '元数据冲突，沿用各列首次出现时的设置：{0}',
        'Metadata differs. Each column keeps its first definition: {0}',
        sample(conflicts),
      ),
    )
  const sourceName = source
    ? available(tx('来源文件', 'Source file'), new Set([...names, ...derived]))
    : ''
  if (sourceName) cols.unshift({ name: sourceName })
  const rows: DataRow[] = []
  for (const batch of batches) {
    const label = available(batch.name, labels)
    if (label !== batch.name)
      notes.push(
        tx('文件名重复，请核对批次：{0}', 'Repeated file name. Check this batch: {0}', batch.name),
      )
    for (const row of batch.rows) rows.push(sourceName ? { [sourceName]: label, ...row } : row)
  }
  const summary = tx(
    '共 {0} 张表，追加 {1} 行。',
    'Tables: {0}. Rows appended: {1}.',
    batches.length,
    rows.length - batches[0].rows.length,
  )
  return {
    sheet: { rows, cols, fields: [...fields.values()], large: batches.some((b) => b.large) },
    summary,
    notes,
  }
}

export function combine(input: Combination) {
  const result = input.kind === 'merge' ? merge(input) : append(input)
  const { rows, cols } = result.sheet
  // Keep the full header for row-only exports. Sparse cells must not resolve to prototype members.
  const header = Object.fromEntries(cols.map(({ name }) => [name, undefined]))
  const reserved = Object.fromEntries(
    cols.filter(({ name }) => name in Object.prototype).map(({ name }) => [name, undefined]),
  )
  if (rows.length) rows[0] = { ...header, ...rows[0] }
  if (Object.keys(reserved).length) {
    for (let i = 1; i < rows.length; i++) rows[i] = { ...reserved, ...rows[i] }
  }
  return result
}
