import type { SemMoments } from 'psychpen/sem'

import { version } from '../../../package.json'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../../hooks/useNav'
import type { DataRow } from '../../types'
import type { AnalysisOutput } from '../calculates/analysisResult'
import { tx } from '../locale'
import { menuName } from '../menu'
import { shortId } from '../utils'
import type { Recipe, Study } from './recipe'

export type MethodId = keyof typeof labels
export type Method = (typeof labels)[MethodId]
export function methodId(name: Method): MethodId {
  for (const key in labels) if (isMethod(key) && labels[key] === name) return key
  throw new Error(tx('无法识别统计方法', 'Unknown statistical method'))
}
export function isMethod(key: string): key is MethodId {
  return Object.hasOwn(labels, key)
}
export interface Plan {
  method: MethodId
  values: object
  recipe: Recipe
}
export type Origin = 'manual' | 'assistant' | 'replay'
export interface Entry extends Plan, Omit<AnalysisOutput, 'attachment'> {
  id: string
  study: string
  revision: number
  created: number
  origin: Origin
  app: string
  columns: string[]
  inputRows: number
  complete?: number
  previous?: { id: string; inputRows: number; complete?: number }
}
export interface Completed extends AnalysisOutput {
  method: Method
  values: object
}
type SampleInput = Partial<Pick<Entry, 'method' | 'values' | 'inputRows'>>
export function momentInput(source: SampleInput) {
  if (source.method !== 'ADVANCED_SEM' || !source.values) return
  const { values } = source
  return 'moments' in values && typeof values.moments === 'string'
    ? values.moments.trim() || undefined
    : undefined
}

const matrices = new WeakMap<
  SampleInput,
  Pick<SemMoments, 'n' | 'variables'> & { raw: string; key: string }
>()
export function matrixInfo(source: SampleInput) {
  const raw = momentInput(source)
  if (!raw) return
  // Search and each table in a report reuse the same saved matrix.
  const cached = matrices.get(source)
  if (cached?.raw === raw) return cached
  const { variables, covariance, n, divisor = 'n-1', means }: SemMoments = JSON.parse(raw)
  const key = JSON.stringify([variables, covariance, n, divisor, means])
  const info = { raw, key, n, variables }
  matrices.set(source, info)
  return info
}

export function recordColumns(source: Pick<Entry, 'columns'> & SampleInput) {
  return matrixInfo(source)?.variables ?? source.columns
}

export function sampleLabel(source: Pick<Entry, 'inputRows'>) {
  return momentInput(source)
    ? tx('协方差矩阵，N = {0}', 'Covariance matrix, N = {0}', source.inputRows)
    : tx('{0} 行', '{0} rows', source.inputRows)
}

export function entryOf(
  result: Completed,
  columns: string[],
  study: Study,
  rows: DataRow[],
  origin: Origin,
  previous?: Entry,
): Entry {
  const { report, chart, tables, values, method } = result
  const id = methodId(method)
  const moments = matrixInfo({ method: id, values })
  // An analysis fitted to supplied moments never uses the active sheet's row count.
  const inputRows = moments?.n ?? rows.length
  const complete =
    !moments && columns.length
      ? rows.reduce(
          (sum, row) =>
            sum + Number(columns.every((c) => Object.hasOwn(row, c) && row[c] !== undefined)),
          0,
        )
      : undefined
  return {
    id: shortId(),
    study: study.id,
    revision: study.revision,
    created: Date.now(),
    app: version,
    origin,
    method: id,
    values: structuredClone(values),
    report,
    chart,
    tables: tables?.map((t) => ({ ...t, precision: t.precision ?? 3 })),
    recipe: study.recipe,
    columns,
    inputRows,
    complete,
    previous: previous
      ? { id: previous.id, inputRows: previous.inputRows, complete: previous.complete }
      : undefined,
  }
}
/**
 * Restrict previews, selection and bulk actions to the same search results.
 * 预览、选择和批量操作均限于同一组搜索结果。
 */
export function filterEntries<T extends Pick<Entry, 'method' | 'columns'>>(
  list: T[],
  query: string,
) {
  const terms = query.normalize('NFKC').trim().toLowerCase().split(/\s+/)
  if (!terms[0]) return list
  return list.filter((x) => {
    const words = [labels[x.method], menuName(labels[x.method], 'en'), ...recordColumns(x)].map(
      (v) => v.normalize('NFKC').toLowerCase(),
    )
    return terms.every((q) => words.some((w) => w.includes(q)))
  })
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
export const maxRecords = 60
export const maxBytes = 8 * 1024 * 1024
const sizes = new WeakMap<Entry, number>()
export function archiveSize(entry: Entry) {
  const old = sizes.get(entry)
  if (old !== undefined) return old
  const size = new TextEncoder().encode(JSON.stringify(entry)).length
  sizes.set(entry, size)
  return size
}
export function prepend(entries: Entry[], entry: Entry) {
  const next: Entry[] = []
  let bytes = 0
  for (const item of [entry, ...entries]) {
    bytes += archiveSize(item)
    if (bytes > maxBytes || next.length === maxRecords) break
    next.push(item)
  }
  if (!next.length)
    throw new Error(
      tx(
        '单次报告超出 8 MiB，请直接下载当前结果',
        'Report exceeds 8 MiB. Download the current result directly',
      ),
    )
  return next
}
