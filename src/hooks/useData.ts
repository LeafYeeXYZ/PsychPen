import { delMany, get as read, set as write, setMany } from 'idb-keyval'
import { create } from 'zustand'

import { calculate, computeColumn, prepareRows } from '../lib/calculates/pipeline'
import { prepend, type Entry } from '../lib/records/archive'
import { configure, newStudy, type Study, type Recipe } from '../lib/records/recipe'
import type { DataRow, Variable } from '../types'

interface Snapshot {
  data: DataRow[] | null
  dataCols: Variable[]
  dataRows: DataRow[]
  isLargeData: boolean
  filterExpression: string
  temporary: boolean
  legacySnapshot: boolean
  study: Study | null
  records: Entry[]
  archiveNotice?: string
}
interface DataState extends Snapshot {
  dataset: number
  revision: number
  setData: (rows: Record<string, unknown>[] | null, isLarge?: boolean) => Promise<void>
  updateData: (cols: Variable[]) => Promise<void>
  addNewVar: (name: string, expression: string, seed?: number) => Promise<void>
  setFilterExpression: (expression: string, seed?: number) => Promise<void>
  record: (entry: Entry) => void
  removeEntries: (ids: string[]) => void
}
const keys = [
  'data',
  'data_cols',
  'data_rows',
  'is_large_data',
  'filter_expression',
  'snapshot_version',
  'study',
  'records',
]
const empty: Snapshot = {
  data: null,
  dataCols: [],
  dataRows: [],
  isLargeData: false,
  filterExpression: '',
  temporary: false,
  legacySnapshot: false,
  study: null,
  records: [],
  archiveNotice: undefined,
}
async function restore(): Promise<Snapshot> {
  const [data, dataCols, dataRows, isLargeData, filterExpression, version, saved, entries] =
    await Promise.all([
      read<DataRow[]>('data'),
      read<Variable[]>('data_cols'),
      read<DataRow[] | null>('data_rows'),
      read<boolean>('is_large_data'),
      read<string>('filter_expression'),
      read<number>('snapshot_version'),
      read<Study>('study'),
      read<Entry[]>('records'),
    ])
  if (!data?.length) return empty
  const cols = dataCols ?? prepareRows(data).cols
  const expression = filterExpression ?? ''
  const study = saved ?? (await newStudy(data, cols, true, expression))
  let temporary = false
  if (!saved)
    try {
      await write('study', study)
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
    records: entries?.filter((r) => r.study === study.id) ?? [],
  }
  if (version === 1 && dataCols?.length && dataRows !== undefined)
    return { ...result, dataCols, dataRows: dataRows ?? data }
  try {
    return { ...result, ...calculate(cols, data, expression, study.recipe.seed) }
  } catch {
    return { ...result, dataCols: cols, dataRows: dataRows ?? data, legacySnapshot: true }
  }
}

// 无法持久化时仍允许在内存中工作。
const initial = await restore().catch(() => ({ ...empty, temporary: true }))
export const useData = create<DataState>()((set, get) => {
  async function save(
    data: DataRow[],
    cols: Variable[],
    study: Study,
    isLargeData: boolean,
    replace = false,
  ) {
    const { filter: filterExpression, seed } = study.recipe
    const { dataCols, dataRows } = calculate(cols, data, filterExpression, seed)
    const next = {
      data,
      dataCols,
      dataRows,
      study,
      isLargeData,
      filterExpression,
      legacySnapshot: false,
    }
    if (!get().temporary) {
      const writes: [string, unknown][] = [
        ['snapshot_version', 1],
        ['data', data],
        ['data_cols', dataCols],
        ['data_rows', dataRows === data ? null : dataRows],
        ['is_large_data', isLargeData],
        ['filter_expression', filterExpression],
        ['study', study],
      ]
      if (replace) writes.push(['records', []])
      await setMany(writes)
    }
    set((state) => ({
      ...next,
      ...(replace ? { records: [], archiveNotice: undefined } : {}),
      dataset: replace && state.data ? state.dataset + 1 : state.dataset,
      revision: state.revision + 1,
    }))
  }
  function current() {
    const state = get()
    if (!state.data || !state.study) throw new Error('数据为空')
    const { study } = state
    return {
      ...state,
      data: state.data,
      recipe: study.recipe,
      revise: (recipe: Recipe) => ({ ...study, recipe, revision: study.revision + 1 }),
    }
  }
  function saveRecords(records: Entry[], archiveNotice?: string) {
    set({ records, archiveNotice })
    if (!get().temporary)
      void write('records', records).catch(() => {
        if (get().records === records)
          set({ archiveNotice: '本机存储空间不足或不可用，记录更改仅在本次会话生效，请及时导出。' })
      })
  }
  return {
    ...initial,
    dataset: 0,
    revision: initial.study?.revision ?? 0,
    async setData(raw, isLarge = false) {
      if (raw === null) {
        const { temporary } = get()
        if (!temporary) await delMany(keys)
        set((state) => ({
          ...empty,
          temporary,
          dataset: state.dataset + 1,
          revision: state.revision + 1,
        }))
        return
      }
      const { data, cols } = prepareRows(raw)
      await save(data, cols, await newStudy(data, cols), isLarge, true)
    },
    updateData(cols) {
      const { data, recipe, revise, isLargeData } = current()
      return save(data, cols, revise(configure(recipe, cols)), isLargeData)
    },
    setFilterExpression(expression, seed = 2026) {
      const { data, dataCols, isLargeData, recipe, revise } = current()
      return save(data, dataCols, revise({ ...recipe, filter: expression, seed }), isLargeData)
    },
    addNewVar(rawName, expression, seed = 2026) {
      const { data, dataCols, dataRows, isLargeData, recipe, revise } = current()
      const name = rawName.trim()
      const rows = computeColumn(name, expression, dataCols, data, dataRows, seed)
      const next = revise({
        ...recipe,
        steps: [...recipe.steps, { kind: 'compute', name, expression, seed }],
      })
      return save(rows, [{ name }, ...dataCols], next, isLargeData)
    },
    record(entry) {
      const { study, records } = get()
      if (!study || entry.study !== study.id) return
      try {
        const next = prepend(records, entry)
        saveRecords(
          next,
          next.length <= records.length ? '已达到本机容量上限，最早的记录已移出。' : undefined,
        )
      } catch (error) {
        set({ archiveNotice: error instanceof Error ? error.message : '记录保存失败' })
      }
    },
    removeEntries(ids) {
      const remove = new Set(ids)
      saveRecords(get().records.filter((r) => !remove.has(r.id)))
    },
  }
})
