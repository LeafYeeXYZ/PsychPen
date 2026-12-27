import { delMany, get as read, setMany } from 'idb-keyval'
import { create } from 'zustand'

import { calculate, computeColumn, prepareRows } from '../lib/calculates/pipeline'
import type { DataRow, Variable } from '../types'

interface Snapshot {
  data: DataRow[] | null
  dataCols: Variable[]
  dataRows: DataRow[]
  isLargeData: boolean
  filterExpression: string
  temporary: boolean
  legacySnapshot: boolean
}
interface DataState extends Snapshot {
  dataset: number
  revision: number
  setData: (rows: Record<string, unknown>[] | null, isLarge?: boolean) => Promise<void>
  updateData: (cols: Variable[]) => Promise<void>
  addNewVar: (name: string, expression: string) => Promise<void>
  setFilterExpression: (expression: string) => Promise<void>
}

const keys = [
  'data',
  'data_cols',
  'data_rows',
  'is_large_data',
  'filter_expression',
  'snapshot_version',
]
const empty: Snapshot = {
  data: null,
  dataCols: [],
  dataRows: [],
  isLargeData: false,
  filterExpression: '',
  temporary: false,
  legacySnapshot: false,
}

async function restore(): Promise<Snapshot> {
  const [data, dataCols, dataRows, isLargeData, filterExpression, version] = await Promise.all([
    read<DataRow[]>('data'),
    read<Variable[]>('data_cols'),
    read<DataRow[] | null>('data_rows'),
    read<boolean>('is_large_data'),
    read<string>('filter_expression'),
    read<number>('snapshot_version'),
  ])
  if (!data?.length) return empty
  const cols = dataCols ?? prepareRows(data).cols
  const expression = filterExpression ?? ''
  const result = { ...empty, data, isLargeData: isLargeData ?? false, filterExpression: expression }
  // 当前版本已经原子保存所有列和行，避免刷新时重新抽取随机筛选样本
  if (version === 1 && dataCols?.length && dataRows !== undefined)
    return { ...result, dataCols, dataRows: dataRows ?? data }
  try {
    return { ...result, ...calculate(cols, data, expression) }
  } catch {
    // 旧版表达式可能使用已不支持的语法，保留原始数据和最近一次可用快照
    return { ...result, dataCols: cols, dataRows: dataRows ?? data, legacySnapshot: true }
  }
}

// 禁用站点存储时保留本次会话的分析功能。
const initial = await restore().catch(() => ({ ...empty, temporary: true }))
export const useData = create<DataState>()((set, get) => {
  async function save(
    data: DataRow[],
    cols: Variable[],
    filterExpression: string,
    isLargeData: boolean,
    replace = false,
  ) {
    const { dataCols, dataRows } = calculate(cols, data, filterExpression)
    const next = { data, dataCols, dataRows, isLargeData, filterExpression, legacySnapshot: false }
    if (!get().temporary)
      await setMany([
        ['snapshot_version', 1],
        ['data', data],
        ['data_cols', dataCols],
        ['data_rows', dataRows === data ? null : dataRows],
        ['is_large_data', isLargeData],
        ['filter_expression', filterExpression],
      ])
    set((state) => ({
      ...next,
      dataset: replace && state.data ? state.dataset + 1 : state.dataset,
      revision: state.revision + 1,
    }))
  }
  function current() {
    const snapshot = get()
    if (!snapshot.data) throw new Error('数据为空')
    return { ...snapshot, data: snapshot.data }
  }
  return {
    ...initial,
    dataset: 0,
    revision: 0,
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
      await save(data, cols, '', isLarge, true)
    },
    updateData(cols) {
      const { data, filterExpression, isLargeData } = current()
      return save(data, cols, filterExpression, isLargeData)
    },
    setFilterExpression(expression) {
      const { data, dataCols, isLargeData } = current()
      return save(data, dataCols, expression, isLargeData)
    },
    addNewVar(rawName, expression) {
      const { data, dataCols, dataRows, filterExpression, isLargeData } = current()
      const name = rawName.trim()
      const rows = computeColumn(name, expression, dataCols, data, dataRows)
      return save(rows, [{ name }, ...dataCols], filterExpression, isLargeData)
    },
  }
})
