import { delMany, getMany, set, setMany, update } from 'idb-keyval'

import type { DataRow, Variable } from '../../types'
import { STATISTICS_SUB_PAGES_LABELS } from '../catalog'
import { tx } from '../locale'
import type { Study } from './recipe'
import type { Entry, ReportItem } from './report'

interface Draft {
  report: ReportItem[]
  reportDirty: boolean
}
export const emptyReport: Draft & { reportNotice?: string } = {
  report: [],
  reportDirty: false,
  reportNotice: undefined,
}

export interface Snapshot extends Draft {
  base: DataRow[] | null
  data: DataRow[] | null
  dataCols: Variable[]
  /**
   * All rows after imputation and derivation, before filtering. Older snapshots may omit them.
   * 处理缺失值和子变量后、筛选前的全部行。旧版快照可能缺少这些行。
   */
  unfiltered: DataRow[] | undefined
  dataRows: DataRow[]
  isLargeData: boolean
  filterExpression: string
  temporary: boolean
  legacySnapshot: boolean
  study: Study | null
  reportNotice?: string
}

interface Stored {
  data: DataRow[]
  source_rows: DataRow[] | null
  data_cols: Variable[]
  data_rows: DataRow[] | null
  is_large_data: boolean
  filter_expression: string
  snapshot_version: number
  study: Study
  report: Draft & { study: string | null; migrated?: boolean }
  records: Entry[]
}
const keys: (keyof Stored)[] = [
  'data',
  'source_rows',
  'data_cols',
  'data_rows',
  'is_large_data',
  'filter_expression',
  'snapshot_version',
  'study',
  'report',
  'records',
]
export const empty: Snapshot = {
  base: null,
  data: null,
  dataCols: [],
  unfiltered: undefined,
  dataRows: [],
  isLargeData: false,
  filterExpression: '',
  temporary: false,
  legacySnapshot: false,
  study: null,
  ...emptyReport,
}

export function clearSnapshot() {
  return delMany(keys)
}

export function reportStorageWarning() {
  return tx(
    '统计报告未能保存到本机，请在离开前导出。',
    'The statistical report couldn’t be saved locally. Export it before leaving.',
  )
}

export async function storeReport(study: string | null, draft: Draft) {
  await update<Stored['report']>('report', (stored) => {
    if (stored && stored.study !== study)
      throw new Error(tx('其他页面已替换数据', 'Data replaced in another tab'))
    return { study, ...draft }
  })
}

async function restoreReport(study: string, draft?: Stored['report'], entries?: Entry[]) {
  if (!draft && Array.isArray(entries) && entries.length) {
    // The old archive was newest first. Replace it atomically so clearing a draft stays final.
    const report = entries
      .filter(
        (entry) =>
          entry?.study === study &&
          typeof entry.id === 'string' &&
          entry.id &&
          Object.hasOwn(STATISTICS_SUB_PAGES_LABELS, entry.method) &&
          Array.isArray(entry.columns) &&
          entry.columns.every((column) => typeof column === 'string') &&
          entry.values &&
          typeof entry.values === 'object' &&
          typeof entry.report === 'string' &&
          entry.report.trim(),
      )
      .toReversed()
      .map((entry): Entry => ({
        id: entry.id,
        study,
        method: entry.method,
        revision: entry.revision,
        columns: entry.columns,
        values: entry.values,
        report: entry.report,
        chart: entry.chart,
        tables: entry.tables,
        inputRows: entry.inputRows,
      }))
    draft = {
      study,
      report,
      reportDirty: !!report.length,
      migrated: !!report.length,
    }
    try {
      await setMany([
        ['report', draft],
        ['records', []],
      ])
    } catch {
      return {
        report,
        reportDirty: !!report.length,
        reportNotice: reportStorageWarning(),
      }
    }
  }
  if (draft?.study !== study) return emptyReport
  const { report, reportDirty, migrated } = draft
  return {
    report,
    reportDirty,
    reportNotice: migrated
      ? tx(
          '已将旧版分析记录按时间顺序转为统计报告草稿。',
          'Previous analyses were added to this draft in chronological order.',
        )
      : undefined,
  }
}

export function storeFilter(study: Study) {
  return update<Study>('study', (stored) => {
    if (!stored || stored.id !== study.id || stored.revision !== study.revision - 1)
      throw new Error(
        tx(
          '本机数据已在其他页面更新，请刷新后重试',
          'Data changed in another tab. Refresh and try again',
        ),
      )
    return study
  })
}

type Contents = Pick<Snapshot, 'base' | 'dataCols' | 'isLargeData'> & {
  data: DataRow[]
  unfiltered: DataRow[]
  study: Study
}
export function storeSnapshot(next: Contents, previous: Snapshot, replace: boolean) {
  const writes: Partial<Stored> = {
    snapshot_version: 2,
    data: next.data,
    data_cols: next.dataCols,
    data_rows: next.unfiltered === next.data ? null : next.unfiltered,
    is_large_data: next.isLargeData,
    filter_expression: '',
    study: next.study,
  }
  if (replace || previous.base !== next.base) writes.source_rows = next.base
  if (replace) writes.report = { study: next.study.id, ...emptyReport }
  return setMany(Object.entries(writes))
}

export async function restore(): Promise<Snapshot> {
  // A single transaction keeps rows, columns and filters from the same save.
  const values = await getMany<unknown>(keys)
  const {
    data,
    source_rows: base,
    data_cols: dataCols,
    data_rows: dataRows,
    is_large_data: isLargeData,
    filter_expression: filterExpression,
    snapshot_version: version,
    study: saved,
    report: draft,
    records: entries,
  } = Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Partial<Stored>
  if (!data?.length) {
    if (draft?.study !== null) return empty
    return { ...empty, report: draft.report, reportDirty: draft.reportDirty }
  }
  const cols = dataCols?.length
    ? dataCols
    : (await import('../calculates/pipeline')).prepareRows(data).cols
  const expression = (version === 2 ? saved?.recipe.filter : filterExpression) ?? ''
  const study = saved ?? (await import('./recipe')).newStudy(data, cols, expression)
  let temporary = false
  if (!saved)
    try {
      await set('study', study)
    } catch {
      temporary = true
    }
  const result = {
    ...empty,
    study,
    temporary,
    data,
    isLargeData: isLargeData ?? false,
    filterExpression: expression,
    base: base ?? null,
    ...(await restoreReport(study.id, draft, entries)),
  }
  if (version === 1 && dataCols?.length && dataRows !== undefined)
    return { ...result, dataCols, dataRows: dataRows ?? data }
  try {
    if (version === 2 && saved && dataCols?.length && dataRows !== undefined) {
      const unfiltered = dataRows ?? data
      return {
        ...result,
        dataCols,
        unfiltered,
        dataRows: expression
          ? (await import('../calculates/pipeline')).applyFilter(
              dataCols,
              unfiltered,
              expression,
              study.recipe.seed,
            )
          : unfiltered,
      }
    }
    // Legacy snapshots may lack source data or metadata and need a full save on the next edit.
    const { calculate } = await import('../calculates/pipeline')
    const recalculated = calculate(cols, data, expression, study.recipe.seed)
    return { ...result, dataCols: recalculated.dataCols, dataRows: recalculated.dataRows }
  } catch {
    return {
      ...result,
      dataCols: cols,
      dataRows: version === 2 && expression ? [] : (dataRows ?? data),
      legacySnapshot: true,
    }
  }
}
