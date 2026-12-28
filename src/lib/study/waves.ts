import type { DataRow, Variable } from '../../types'
import { compileExpression } from '../calculates/expression'
import { calculate } from '../calculates/pipeline'
import { tx } from '../locale'
import { generator } from '../random'

type Key = number | string
export type Policy = 'ask' | 'hold' | 'first' | 'last'
type Basis = { english?: boolean; id: string; time: string; filter: string; seed: number }
export type WideStep = Basis & { kind: 'wide'; policy: Policy }
type Series = { name: string; columns: string[] }
export type LongStep = Basis & { kind: 'long'; waves: Key[]; series: Series[]; markers?: string[] }
export type Shape = WideStep | LongStep
export interface Observation {
  row: DataRow
  index: number
}
export function observations(data: DataRow[], cols: Variable[], filter = '', seed = 2026) {
  const { dataRows, dataCols } = calculate(cols, data)
  const pass = filter.trim() ? compileExpression(filter, dataCols, generator(seed)) : undefined
  const rows: Observation[] = []
  dataRows.forEach((row, i) => {
    if (!pass || pass(row)) rows.push({ row, index: i + 1 })
  })
  if (!rows.length)
    throw new Error(tx('筛选后没有可用记录', 'No observations remain after filtering.'))
  return { rows, cols: dataCols }
}

function column(row: DataRow, name: string) {
  const value = Object.hasOwn(row, name) ? row[name] : undefined
  return value === '' ? undefined : value
}
export function wavesReport(
  rows: Observation[],
  id: string,
  time: string,
  group = '',
  score = '',
  policy: Policy = 'ask',
) {
  if (!id || !time || id === time)
    throw new Error(tx('请分别选择被试 ID 和时点', 'Choose both subject ID and time.'))
  if (group && (group === id || group === time))
    throw new Error(
      tx(
        '请为组别、被试 ID 和时点选择不同的列',
        'Use distinct group, subject ID and time columns.',
      ),
    )
  const byID = new Map<Key, Map<Key, Observation[]>>()
  const missing: number[] = [],
    duplicates: { person: Key; wave: Key; indices: number[] }[] = []
  const times = new Set<Key>()
  for (const observation of rows) {
    const person = column(observation.row, id),
      wave = column(observation.row, time)
    if (wave !== undefined) times.add(wave)
    if (person === undefined || wave === undefined) {
      missing.push(observation.index)
      continue
    }
    const personWaves = byID.get(person) ?? new Map<Key, Observation[]>()
    const bucket = personWaves.get(wave) ?? []
    bucket.push(observation)
    personWaves.set(wave, bucket)
    byID.set(person, personWaves)
  }
  const waves = [...times].toSorted((a, b) =>
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a) < String(b)
        ? -1
        : String(a) > String(b)
          ? 1
          : 0,
  )
  const samples = new Map(waves.map((t) => [t, new Set<Key>()]))
  const kept = new Map<Key, Map<Key, Observation>>()
  const changed: Key[] = [],
    missingGroup: Key[] = []
  let complete = 0,
    people = 0,
    usable = 0,
    ambiguous = 0
  for (const [person, entries] of byID) {
    const chosen = new Map<Key, Observation>()
    const groups = new Set<Key>()
    let valid = 0,
      unknown = false
    for (const [wave, bucket] of entries) {
      if (bucket.length > 1) {
        ambiguous += bucket.length
        duplicates.push({ person, wave, indices: bucket.map((b) => b.index) })
        if (policy === 'ask' || policy === 'hold') continue
      }
      const selected = bucket[policy === 'last' ? bucket.length - 1 : 0]
      chosen.set(wave, selected)
      if (group) {
        const value = column(selected.row, group)
        if (value === undefined) unknown = true
        else groups.add(value)
      }
      if (score && column(selected.row, score) === undefined) continue
      valid++
      usable++
      samples.get(wave)?.add(person)
    }
    if (chosen.size) kept.set(person, chosen)
    if (groups.size > 1) changed.push(person)
    if (unknown) missingGroup.push(person)
    if (valid > 0) people++
    if (valid > 0 && valid === waves.length) complete++
  }
  const base = samples.get(waves[0]) ?? new Set()
  const summary = waves.map((wave) => {
    const sample = samples.get(wave) ?? new Set()
    const retained = [...sample].filter((key) => base.has(key)).length
    return { wave, n: sample.size, lost: base.size - retained, added: sample.size - retained }
  })
  return {
    waves,
    duplicates,
    missing,
    ambiguous,
    kept,
    complete,
    people,
    usable,
    changed,
    missingGroup,
    summary,
  }
}
function ensureNames(names: string[]) {
  if (names.some((n) => !n.trim()) || new Set(names).size !== names.length)
    throw new Error(
      tx(
        '转换后的列名为空或重复，请修改变量名和时点',
        'Output names are empty or duplicated. Check the names and time points.',
      ),
    )
}
function guardSize(rows: number, columns: number) {
  if (!rows) throw new Error(tx('没有可转换的观测', 'No observations to reshape.'))
  if (columns > 16384 || rows * columns > 5000000)
    throw new Error(
      tx(
        '展开后会超过 16384 列或 500 万个单元格，请减少时点或变量',
        'The output would exceed 16,384 columns or five million cells. Reduce time points or variables.',
      ),
    )
}
function uniqueName(used: Set<string>, name: string) {
  let next = name
  while (used.has(next)) next = '_' + next
  return next
}
function outputColumn(name: string, source?: Variable): Variable {
  return {
    name,
    ...(source?.scored || source?.reversed
      ? { scored: source.scored, reversed: source.reversed }
      : {}),
  }
}
function toWide(rows: Observation[], cols: Variable[], step: WideStep) {
  const { id, time, policy } = step
  if (![id, time].every((key) => cols.some((c) => c.name === key)))
    throw new Error(tx('找不到被试 ID 或时点列', 'Missing subject ID or time column.'))
  const { kept, duplicates, missing, waves } = wavesReport(rows, id, time, '', '', policy)
  if ((duplicates.length || missing.length) && policy === 'ask')
    throw new Error(
      tx('存在重复或缺失的键，请先明确处理方式', 'Choose how to handle duplicate or missing keys.'),
    )
  const values = cols.filter((c) => c.name !== id && c.name !== time)
  guardSize(kept.size, 1 + (values.length + 1) * waves.length)
  const source = uniqueName(new Set(cols.map((c) => c.name)), step.english ? 'SourceRow' : '源行号')
  const markers = waves.map((t) => source + '@' + t)
  const series = values.map((c) => ({ name: c.name, columns: waves.map((t) => c.name + '@' + t) }))
  const columns: Variable[] = [
    { name: id },
    ...markers.map((name) => ({ name })),
    ...series.flatMap((s, i) => s.columns.map((name) => outputColumn(name, values[i]))),
  ]
  ensureNames(columns.map((c) => c.name))
  const data = [...kept].map(([person, entries]) => {
    const row: DataRow = { [id]: person }
    waves.forEach((t, i) => {
      const observed = entries.get(t)
      row[markers[i]] = observed?.index
      for (const s of series) row[s.columns[i]] = observed && column(observed.row, s.name)
    })
    return row
  })
  const inverse: LongStep = {
    ...(step.english ? { english: true } : {}),
    kind: 'long',
    id,
    time,
    filter: '',
    seed: 2026,
    markers,
    waves,
    series,
  }
  return { data, columns, inverse }
}

export function toLong(rows: Observation[], cols: Variable[], step: LongStep) {
  const { id, time, waves, series, markers } = step
  if (!id || !time || id === time || !waves.length || (!series.length && !markers))
    throw new Error(
      tx(
        '请选择 ID，并设置时点和测量列',
        'Choose an ID and specify time points and measurement columns.',
      ),
    )
  if (new Set(waves.map(String)).size !== waves.length || waves.some((w) => !String(w).trim()))
    throw new Error(tx('请填写互不重复的时点', 'Enter distinct time points.'))
  const lookup = new Map(cols.map((c) => [c.name, c]))
  const mapped = [...series.flatMap((s) => s.columns), ...(markers ?? [])]
  if (!lookup.has(id) || mapped.some((n) => !lookup.has(n)))
    throw new Error(tx('变量不存在，请核对映射', 'Column not found. Check the mapping.'))
  if (mapped.includes(id) || new Set(mapped).size !== mapped.length)
    throw new Error(
      tx(
        '测量列不得重复或使用被试 ID',
        'Choose distinct measurement columns separate from the subject ID.',
      ),
    )
  if (
    series.some((s) => s.columns.length !== waves.length) ||
    (markers && markers.length !== waves.length)
  )
    throw new Error(
      tx(
        '每组测量列数必须与时点数相同',
        'Match each measurement series to the number of time points.',
      ),
    )
  const used = new Set([id, ...mapped])
  const carry = cols.filter((c) => !used.has(c.name))
  const source = uniqueName(
    new Set([id, time, ...carry.map((c) => c.name), ...series.map((s) => s.name)]),
    step.english ? 'SourceRow' : '源行号',
  )
  const columns = [
    { name: id },
    { name: time },
    ...carry.map((c) => outputColumn(c.name, c)),
    ...series.map((s) => outputColumn(s.name, lookup.get(s.columns[0]))),
    { name: source },
  ]
  ensureNames(columns.map((c) => c.name))
  guardSize(rows.length * waves.length, columns.length)
  const data: DataRow[] = [],
    seen = new Set<Key>(),
    origins = new Set<number>()
  for (const { row, index } of rows) {
    const person = column(row, id)
    if (person === undefined || seen.has(person))
      throw new Error(
        tx(
          '宽表被试 ID 必须唯一且非空，请核对第 {0} 行',
          'The wide table needs unique, nonempty IDs. Check row {0}.',
          index,
        ),
      )
    seen.add(person)
    waves.forEach((t, i) => {
      const marker = markers ? column(row, markers[i]) : index
      if (marker === undefined) {
        if (series.some((s) => column(row, s.columns[i]) !== undefined))
          throw new Error(
            tx(
              '测量值缺少对应源行号，请核对第 {0} 行的时点 {1}',
              'Missing source row for row {0} at time {1}.',
              index,
              t,
            ),
          )
        return
      }
      if (
        typeof marker !== 'number' ||
        !Number.isSafeInteger(marker) ||
        marker < 1 ||
        (markers && origins.has(marker))
      )
        throw new Error(
          tx('宽表源行号无效或重复', 'Invalid or duplicate source row in the wide table.'),
        )
      origins.add(marker)
      const output: DataRow = Object.create(null)
      output[id] = person
      output[time] = t
      output[source] = marker
      for (const c of carry) output[c.name] = column(row, c.name)
      for (const s of series) output[s.name] = column(row, s.columns[i])
      data.push(output)
    })
  }
  if (!data.length) throw new Error(tx('没有可还原的记录', 'No records to restore.'))
  if (markers) data.sort((a, b) => Number(a[source]) - Number(b[source]))
  return { data, columns, inverse: undefined }
}
export function reshape(data: DataRow[], cols: Variable[], step: Shape) {
  const before = observations(data, cols, step.filter, step.seed)
  return step.kind === 'wide'
    ? toWide(before.rows, before.cols, step)
    : toLong(before.rows, before.cols, step)
}
export function describeShape(step: Shape) {
  const details =
    step.kind === 'wide'
      ? tx(
          '长转宽 · {0}',
          'Long to wide · {0}',
          {
            ask: tx('要求键唯一', 'Require unique keys'),
            hold: tx('暂缓全部重复键', 'Set aside all duplicate keys'),
            first: tx('重复键保留首条', 'Keep the first occurrence'),
            last: tx('重复键保留末条', 'Keep the last occurrence'),
          }[step.policy],
        )
      : tx(
          '宽转长 · {0} · {1}',
          'Wide to long · {0} · {1}',
          step.waves.join(tx('、', ', ')),
          step.series
            .map((s) => s.name + ' ← ' + s.columns.join(tx('、', ', ')))
            .join(tx('，', ', ')),
        )
  return (
    details +
    ' · ' +
    step.id +
    ' × ' +
    step.time +
    (step.filter
      ? tx(' · 筛选 {0} · 种子 {1}', ' · Filter: {0} · Seed: {1}', step.filter, step.seed)
      : '')
  )
}
