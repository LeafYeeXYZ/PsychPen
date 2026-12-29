import { delMany, getMany, set, setMany, update } from 'idb-keyval'

import type { DataRow, Variable } from '../../types'
import { tx } from '../locale'
import type { Entry } from './archive'
import type { Study } from './recipe'

export interface Snapshot {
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
  records: Entry[]
  archiveNotice?: string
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
  records: [],
  archiveNotice: undefined,
}

export function clearSnapshot() {
  return delMany(keys)
}

export function storeRecords(records: Entry[]) {
  return set('records', records)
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
  if (replace) writes.records = []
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
    records: entries,
  } = Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Partial<Stored>
  if (!data?.length) return empty
  const cols = dataCols?.length
    ? dataCols
    : (await import('../calculates/pipeline')).prepareRows(data).cols
  const expression = (version === 2 ? saved?.recipe.filter : filterExpression) ?? ''
  const study = saved ?? (await (await import('./recipe')).newStudy(data, cols, true, expression))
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
    records: entries?.filter((r) => r.study === study.id) ?? [],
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
