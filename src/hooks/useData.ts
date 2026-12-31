import { create } from 'zustand'

import { tx } from '../lib/locale'
import type { Study, Recipe } from '../lib/records/recipe'
import type { ReportItem } from '../lib/records/report'
import {
  clearSnapshot,
  empty,
  emptyReport,
  reportStorageWarning,
  restore,
  storeFilter,
  storeReport,
  storeSnapshot,
  type Snapshot,
} from '../lib/records/storage'
import type { Field } from '../lib/study/fields'
import type { ScaleRule } from '../lib/study/score'
import type { Shape } from '../lib/study/waves'
import type { DataRow, Variable } from '../types'

const loadPipeline = () => import('../lib/calculates/pipeline')
const loadRecipe = () => import('../lib/records/recipe')

interface DataState extends Snapshot {
  dataset: number
  revision: number
  setData: (
    rows: Record<string, unknown>[] | null,
    isLarge?: boolean,
    fields?: Field[],
  ) => Promise<boolean>
  applyScale: (rule: ScaleRule, replace?: boolean) => Promise<void>
  convert: (shape: Shape) => Promise<void>
  restoreSource: () => Promise<void>
  updateData: (cols: Variable[], fields?: Field[]) => Promise<void>
  addNewVar: (name: string, expression: string, seed?: number) => Promise<void>
  setFilterExpression: (expression: string, seed?: number) => Promise<void>
  setReport: (items: ReportItem[]) => void
  setDigits: (digits: number) => void
  markExported: () => void
}
export const useData = create<DataState>()((set, get) => {
  async function save(
    data: DataRow[],
    cols: Variable[],
    study: Study,
    options: { replace?: boolean; base?: DataRow[] | null; isLargeData?: boolean } = {},
  ) {
    const previous = get()
    const { replace = false, base = previous.base, isLargeData = previous.isLargeData } = options
    const { calculate } = await loadPipeline()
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
    if (!previous.temporary) await storeSnapshot(next, previous, replace)
    set((state) => ({
      ...next,
      ...(replace ? emptyReport : {}),
      dataset: replace && state.data ? state.dataset + 1 : state.dataset,
      revision: state.revision + 1,
    }))
  }
  function current() {
    const state = get()
    if (!state.data || !state.study) throw new Error(tx('数据为空', 'No data'))
    const { study } = state
    return {
      ...state,
      data: state.data,
      recipe: study.recipe,
      revise: (recipe: Recipe) => ({ ...study, recipe, revision: study.revision + 1 }),
    }
  }
  function saveReport(report: ReportItem[], digits: number, reportDirty = !!report.length) {
    const { study, temporary } = get()
    if (!study || report.some((item) => item.study !== study.id))
      throw new Error(
        tx('数据已更换，请重新生成结果', 'The dataset changed. Generate the result again.'),
      )
    const draft = { report, digits, reportDirty }
    set({ ...draft, reportNotice: temporary ? reportStorageWarning() : undefined })
    if (!temporary)
      void storeReport(study.id, draft).catch(() => {
        const state = get()
        if (state.report === report && state.digits === digits && state.reportDirty === reportDirty)
          set({ reportNotice: reportStorageWarning() })
      })
  }
  return {
    ...empty,
    dataset: 0,
    revision: 0,
    async setData(raw, isLarge = false, fields) {
      if (raw === null) {
        const { temporary } = get()
        if (!temporary) await clearSnapshot()
        set((state) => ({
          ...empty,
          temporary,
          dataset: state.dataset + 1,
          revision: state.revision + 1,
        }))
        return true
      }
      const [{ prepareRows }, { newStudy }] = await Promise.all([loadPipeline(), loadRecipe()])
      if (
        get().reportDirty &&
        typeof window !== 'undefined' &&
        !window.confirm(
          tx(
            '替换数据会清除尚未导出的统计报告。仍要替换吗？',
            'Replacing the data will clear unexported changes to the statistical report. Continue?',
          ),
        )
      )
        return false
      const { data, cols } = prepareRows(raw)
      await save(
        data,
        cols,
        { ...newStudy(data, cols), fields },
        { replace: true, base: null, isLargeData: isLarge },
      )
      return true
    },
    async applyScale(rule, replace = false) {
      const [{ replaySteps, sourceRows }, { addScale }] = await Promise.all([
        loadRecipe(),
        import('../lib/study/score'),
      ])
      const { data, dataCols, base, recipe, revise } = current()
      const step = { kind: 'score' as const, rule }
      if (replace) {
        const index = recipe.steps.findLastIndex(
          (s) => s.kind === 'score' && s.rule.name === rule.name,
        )
        if (
          index < 0 ||
          !dataCols.some((c) => c.name === rule.name && c.scored?.scale === rule.name)
        )
          throw new Error(tx('请确认要修订的计分列', 'Select the score column to update'))
        const next = revise({ ...recipe, steps: recipe.steps.with(index, step) })
        const result = replaySteps(base ?? sourceRows(data, recipe), next.recipe)
        return save(result.data, result.columns, { ...next, inverse: result.inverse })
      }
      const result = addScale(data, dataCols, rule)
      return save(
        result.data,
        result.columns,
        revise({ ...recipe, steps: [...recipe.steps, step] }),
      )
    },
    async convert(shape) {
      const [{ reshape }, { sourceRows }] = await Promise.all([
        import('../lib/study/waves'),
        loadRecipe(),
      ])
      const { data, dataCols, base, recipe, revise } = current()
      if (recipe.filter !== shape.filter || recipe.seed !== shape.seed)
        throw new Error(tx('筛选已变化，请刷新预览', 'The filter changed. Refresh the preview'))
      const result = reshape(data, dataCols, shape)
      const next = revise({ ...recipe, filter: '', seed: 2026, steps: [...recipe.steps, shape] })
      return save(
        result.data,
        result.columns,
        { ...next, inverse: result.inverse },
        { base: base ?? sourceRows(data, recipe) },
      )
    },
    async restoreSource() {
      const { sourceRows } = await loadRecipe()
      const { data, base, recipe, revise } = current()
      const original = base ?? sourceRows(data, recipe)
      const next = revise({ ...recipe, steps: [], filter: '', seed: 2026 })
      return save(
        original,
        recipe.source.names.map((name) => ({ name })),
        { ...next, inverse: undefined },
        { base: null },
      )
    },
    async updateData(cols, fields) {
      const { configure } = await loadRecipe()
      if (fields) (await import('../lib/study/fields')).validateFields(fields)
      const { data, recipe, revise } = current()
      const next = revise(configure(recipe, cols))
      return save(data, cols, fields ? { ...next, fields } : next)
    },
    async setFilterExpression(expression, seed = 2026) {
      const { applyFilter } = await loadPipeline()
      const { data, dataCols, unfiltered, temporary, recipe, revise } = current()
      const study = revise({ ...recipe, filter: expression, seed })
      if (!unfiltered) return save(data, dataCols, study)
      const dataRows = applyFilter(dataCols, unfiltered, expression, seed)
      if (!temporary) await storeFilter(study)
      set((state) => ({
        study,
        dataRows,
        filterExpression: expression,
        revision: state.revision + 1,
      }))
    },
    async addNewVar(rawName, expression, seed = 2026) {
      const [{ computeColumn }, { reverseFormula }] = await Promise.all([
        loadPipeline(),
        import('../lib/study/score'),
      ])
      const { data, dataCols, dataRows, unfiltered, recipe, revise } = current()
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
      )
    },
    setReport(items) {
      saveReport(items, get().digits)
    },
    setDigits(digits) {
      const state = get()
      if (Number.isInteger(digits) && digits >= 2 && digits <= 6 && digits !== state.digits)
        saveReport(state.report, digits)
    },
    markExported() {
      const { report, digits } = get()
      saveReport(report, digits, false)
    },
  }
})

// Zustand retains the initial snapshot. Restore later so replaced data can be collected.
await restore().then(
  (snapshot) => useData.setState({ ...snapshot, revision: snapshot.study?.revision ?? 0 }),
  () => useData.setState({ temporary: true }),
)
