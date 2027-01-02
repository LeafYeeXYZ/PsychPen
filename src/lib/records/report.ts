import type { SemMoments } from 'psychpen/sem'

import type { DataRow } from '../../types'
import type { AnalysisOutput } from '../calculates/analysisResult'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../catalog'
import { tx } from '../locale'
import type { Figure } from '../plots/paper'
import { shortId } from '../utils'
import type { Study } from './recipe'

export type MethodId = keyof typeof labels
export type Method = (typeof labels)[MethodId]
export function methodId(name: Method): MethodId {
  for (const key in labels) if (isMethod(key) && labels[key] === name) return key
  throw new Error(tx('无法识别统计方法', 'Unknown statistical method'))
}
function isMethod(key: string): key is MethodId {
  return Object.hasOwn(labels, key)
}
export interface Entry extends Omit<AnalysisOutput, 'attachment' | 'derived'> {
  method: MethodId
  values: object
  id: string
  study: string
  revision: number
  columns: string[]
  inputRows: number
}
export type SavedPlot = {
  id: string
  study: string
  title: string
  columns: string[]
  figure: Figure
}

export interface SavedCalculation extends Omit<AnalysisOutput, 'attachment' | 'derived'> {
  id: string
  study: string | null
  title: string
}
export type ReportItem = Entry | SavedPlot | SavedCalculation

export interface Completed extends AnalysisOutput {
  method: Method
  values: object
}
type SampleInput = Pick<Entry, 'method' | 'values'>
export function momentInput(source: SampleInput) {
  if (source.method !== 'ADVANCED_SEM' || !source.values) return
  const { values } = source
  return 'moments' in values && typeof values.moments === 'string'
    ? values.moments.trim() || undefined
    : undefined
}

export function matrixInfo(source: SampleInput) {
  const raw = momentInput(source)
  if (!raw) return
  const { n, variables }: SemMoments = JSON.parse(raw)
  return { n, variables }
}

export function recordColumns(source: Pick<Entry, 'columns'> & SampleInput) {
  return matrixInfo(source)?.variables ?? source.columns
}

export function entryOf(
  result: Completed,
  columns: string[],
  study: Study,
  rows: DataRow[],
): Entry {
  const { report, chart, tables, values, method } = result
  const id = methodId(method)
  const moments = matrixInfo({ method: id, values })
  // An analysis fitted to supplied moments never uses the active sheet's row count.
  const inputRows = moments?.n ?? rows.length
  return {
    id: shortId(),
    study: study.id,
    revision: study.revision,
    method: id,
    values: structuredClone(values),
    report,
    chart,
    tables,
    columns,
    inputRows,
  }
}

export function isCurrent(
  entry: Pick<Entry, 'study' | 'revision'> & SampleInput,
  study: Study | null,
) {
  return (
    !!study &&
    entry.study === study.id &&
    (entry.revision === study.revision || !!momentInput(entry))
  )
}
