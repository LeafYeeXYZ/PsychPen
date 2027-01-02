import type { DataRow, Variable } from '../../types'
import type { DerivedColumn } from '../calculates/analysisResult'
import { sourceRows } from '../calculates/sourceRows'
import { tx } from '../locale'

// Saved values are a snapshot of the fitted sample. Later filter edits must not refit it.
export interface ResultStep {
  kind: 'analysis'
  result: string
  columns: DerivedColumn[]
}

function changed() {
  return new Error(
    tx('无法对应原始记录，请重新计算', 'The rows no longer match. Run the analysis again.'),
  )
}

export function alignResults(
  {
    data,
    dataRows,
    dataCols,
    unfiltered,
  }: {
    data: DataRow[]
    dataRows: DataRow[]
    dataCols: Variable[]
    unfiltered?: DataRow[]
  },
  result: string,
  input: DerivedColumn[],
): ResultStep {
  const filtered = dataRows.length !== data.length
  const positions = filtered ? sourceRows(dataRows, unfiltered) : undefined
  if ((filtered && (!positions || unfiltered?.length !== data.length)) || !input.length)
    throw changed()
  const names = new Set(dataCols.map((c) => c.name))
  const columns = input.map(({ name: base, values }) => {
    if (values.length !== dataRows.length || !base || base === '__proto__') throw changed()
    let name = base
    for (let suffix = 2; names.has(name); suffix++) name = base + '_' + suffix
    names.add(name)
    if (!positions) return { name, values }
    const aligned = Array<number | string | undefined>(data.length).fill(undefined)
    values.forEach((v, i) => {
      aligned[positions[i] - 1] = v
    })
    return { name, values: aligned }
  })
  return { kind: 'analysis', result, columns }
}

export function appendResults(data: DataRow[], columns: Variable[], step: ResultStep) {
  const names = new Set(columns.map((c) => c.name))
  for (const { name, values } of step.columns) {
    if (names.has(name) || values.length !== data.length) throw changed()
    names.add(name)
  }
  return {
    data: data.map((row, i) => {
      const extra: DataRow = {}
      for (const { name, values } of step.columns) extra[name] = values[i]
      return { ...extra, ...row }
    }),
    columns: [...step.columns.map(({ name }) => ({ name })), ...columns],
  }
}
