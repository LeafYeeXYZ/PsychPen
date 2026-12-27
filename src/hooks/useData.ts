import { delMany, get as read, set as write, setMany, update } from 'idb-keyval'
import { create } from 'zustand'

import { prepend, type Entry } from '../lib/records/archive'
import type { Study, Recipe } from '../lib/records/recipe'
import { validateFields, type Field } from '../lib/study/fields'
import { addScale, reverseFormula, type ScaleRule } from '../lib/study/score'
import type { Shape } from '../lib/study/waves'
import type { DataRow, Variable } from '../types'

interface Snapshot {
  base: DataRow[] | null
  data: DataRow[] | null
  dataCols: Variable[]
  /** 处理完缺失与子变量的完整行，旧版筛选快照首次修改时重建。 */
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
interface DataState extends Snapshot {
  dataset: number
  revision: number
  setData: (
    rows: Record<string, unknown>[] | null,
    isLarge?: boolean,
    fields?: Field[],
  ) => Promise<void>
  setFields: (fields: Field[], cols: Variable[]) => Promise<void>
  applyScale: (rule: ScaleRule, replace?: boolean) => Promise<void>
  convert: (shape: Shape) => Promise<void>
  restoreSource: () => Promise<void>
  updateData: (cols: Variable[]) => Promise<void>
  addNewVar: (name: string, expression: string, seed?: number) => Promise<void>
  setFilterExpression: (expression: string, seed?: number) => Promise<void>
  record: (entry: Entry) => void
  removeEntries: (ids: string[]) => void
}
const keys = [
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
const empty: Snapshot = {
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
async function restore(): Promise<Snapshot> {
  const [data, dataCols, dataRows, isLargeData, filterExpression, version, saved, entries, base] =
    await Promise.all([
      read<DataRow[]>('data'),
      read<Variable[]>('data_cols'),
      read<DataRow[] | null>('data_rows'),
      read<boolean>('is_large_data'),
      read<string>('filter_expression'),
      read<number>('snapshot_version'),
      read<Study>('study'),
      read<Entry[]>('records'),
      read<DataRow[] | null>('source_rows'),
    ])
  if (!data?.length) return empty
  const cols = dataCols?.length
    ? dataCols
    : (await import('../lib/calculates/pipeline')).prepareRows(data).cols
  const expression = (version === 2 ? saved?.recipe.filter : filterExpression) ?? ''
  const study =
    saved ?? (await (await import('../lib/records/recipe')).newStudy(data, cols, true, expression))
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
          ? (await import('../lib/calculates/pipeline')).applyFilter(
              dataCols,
              unfiltered,
              expression,
              study.recipe.seed,
            )
          : unfiltered,
      }
    }
    // 旧快照可能缺少原表或列元数据，下一次修改时完整保存。
    const { calculate } = await import('../lib/calculates/pipeline')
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

export const useData = create<DataState>()((set, get) => {
  async function save(
    data: DataRow[],
    cols: Variable[],
    study: Study,
    isLargeData: boolean,
    replace = false,
    base = replace ? null : get().base,
  ) {
    const { calculate } = await import('../lib/calculates/pipeline')
    const { filter: filterExpression, seed } = study.recipe
    const { dataCols, dataRows, unfiltered } = calculate(cols, data, filterExpression, seed)
    const next = {
      base,
      data,
      dataCols,
      unfiltered,
      dataRows,
      study,
      isLargeData,
      filterExpression,
      legacySnapshot: false,
    }
    if (!get().temporary) {
      const writes: [string, unknown][] = [
        ['snapshot_version', 2],
        ['data', data],
        ['data_cols', dataCols],
        ['data_rows', unfiltered === data ? null : unfiltered],
        ['is_large_data', isLargeData],
        ['filter_expression', ''], // 旧快照使用的键，v2 仅读取 study.recipe.filter。
        ['study', study],
      ]
      if (replace || base !== get().base) writes.push(['source_rows', base])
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
          set({ archiveNotice: '本机存储空间不足或不可用，记录更改仅在本次会话生效，请及时导出' })
      })
  }
  return {
    ...empty,
    dataset: 0,
    revision: 0,
    async setData(raw, isLarge = false, fields) {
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
      const [{ prepareRows }, { newStudy }] = await Promise.all([
        import('../lib/calculates/pipeline'),
        import('../lib/records/recipe'),
      ])
      const { data, cols } = prepareRows(raw)
      await save(data, cols, { ...(await newStudy(data, cols)), fields }, isLarge, true)
    },
    async setFields(fields, cols) {
      const { configure } = await import('../lib/records/recipe')
      validateFields(fields)
      const { data, recipe, revise, isLargeData } = current()
      return save(data, cols, { ...revise(configure(recipe, cols)), fields }, isLargeData)
    },
    async applyScale(rule, replace = false) {
      const { materialize, sourceRows } = await import('../lib/records/recipe')
      const { data, dataCols, base, recipe, revise, isLargeData } = current()
      const step = { kind: 'score' as const, rule }
      if (replace) {
        const index = recipe.steps.findLastIndex(
          (s) => s.kind === 'score' && s.rule.name === rule.name,
        )
        if (
          index < 0 ||
          !dataCols.some((c) => c.name === rule.name && c.scored?.scale === rule.name)
        )
          throw new Error('请确认要修订的计分列')
        const next = revise({ ...recipe, steps: recipe.steps.with(index, step) })
        const result = materialize(base ?? sourceRows(data, recipe), next.recipe)
        return save(result.data, result.dataCols, { ...next, inverse: result.inverse }, isLargeData)
      }
      const result = addScale(data, dataCols, rule)
      return save(
        result.data,
        result.columns,
        revise({ ...recipe, steps: [...recipe.steps, step] }),
        isLargeData,
      )
    },
    async convert(shape) {
      const [{ reshape }, { sourceRows }] = await Promise.all([
        import('../lib/study/waves'),
        import('../lib/records/recipe'),
      ])
      const { data, dataCols, base, recipe, revise, isLargeData } = current()
      if (recipe.filter !== shape.filter || recipe.seed !== shape.seed)
        throw new Error('筛选已变化，请刷新预览')
      const result = reshape(data, dataCols, shape)
      const next = revise({ ...recipe, filter: '', seed: 2026, steps: [...recipe.steps, shape] })
      return save(
        result.data,
        result.columns,
        { ...next, inverse: result.inverse },
        isLargeData,
        false,
        base ?? sourceRows(data, recipe),
      )
    },
    async restoreSource() {
      const { sourceRows } = await import('../lib/records/recipe')
      const { data, base, recipe, revise, isLargeData } = current()
      const original = base ?? sourceRows(data, recipe)
      const next = revise({ ...recipe, steps: [], filter: '', seed: 2026 })
      return save(
        original,
        recipe.source.names.map((name) => ({ name })),
        { ...next, inverse: undefined },
        isLargeData,
        false,
        null,
      )
    },
    async updateData(cols) {
      const { configure } = await import('../lib/records/recipe')
      const { data, recipe, revise, isLargeData } = current()
      return save(data, cols, revise(configure(recipe, cols)), isLargeData)
    },
    async setFilterExpression(expression, seed = 2026) {
      const { applyFilter } = await import('../lib/calculates/pipeline')
      const { data, dataCols, unfiltered, temporary, isLargeData, recipe, revise } = current()
      const study = revise({ ...recipe, filter: expression, seed })
      if (!unfiltered) return save(data, dataCols, study, isLargeData)
      const dataRows = applyFilter(dataCols, unfiltered, expression, seed)
      if (!temporary)
        await update<Study>('study', (stored) => {
          if (!stored || stored.id !== study.id || stored.revision !== study.revision - 1)
            throw new Error('本机数据已在其他页面更新，请刷新后重试')
          return study
        })
      set((state) => ({
        study,
        dataRows,
        filterExpression: expression,
        revision: state.revision + 1,
      }))
    },
    async addNewVar(rawName, expression, seed = 2026) {
      const { computeColumn } = await import('../lib/calculates/pipeline')
      const { data, dataCols, dataRows, unfiltered, isLargeData, recipe, revise } = current()
      const name = rawName.trim()
      const rows = computeColumn(name, expression, dataCols, data, unfiltered ?? dataRows, seed)
      const next = revise({
        ...recipe,
        steps: [...recipe.steps, { kind: 'compute', name, expression, seed }],
      })
      return save(
        rows,
        [{ name, reversed: reverseFormula(expression) || undefined }, ...dataCols],
        next,
        isLargeData,
      )
    },
    record(entry) {
      const { study, records } = get()
      if (!study || entry.study !== study.id) return
      try {
        const next = prepend(records, entry)
        saveRecords(
          next,
          next.length <= records.length ? '已达到本机容量上限，最早的记录已移出' : undefined,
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

// Zustand 会保留初始快照。恢复的数据只进入当前状态，清除或替换后可被回收。
await restore().then(
  (snapshot) => useData.setState({ ...snapshot, revision: snapshot.study?.revision ?? 0 }),
  () => useData.setState({ temporary: true }),
)
