import type { Sheet } from 'psychpen/sheet'
import { create } from 'zustand'

import type { DerivedColumn } from '../lib/calculates/analysisResult'
import { tx } from '../lib/locale'
import type { Study, Recipe } from '../lib/records/recipe'
import type { Entry, ReportItem } from '../lib/records/report'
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
import type { Layout } from '../lib/study/experiment'
import type { ExperimentPreview } from '../lib/study/experimentPreview'
import type { Field } from '../lib/study/fields'
import type { RandomPreview } from '../lib/study/randomPreview'
import type { ScaleRule } from '../lib/study/score'
import type { Shape } from '../lib/study/waves'
import { dateSeed, shortId } from '../lib/utils'
import type { DataRow, Variable } from '../types'

const loadPipeline = () => import('../lib/calculates/pipeline')
const loadRecipe = () => import('../lib/records/recipe')

type ImportedSheet = Pick<Sheet, 'rows' | 'cols'> & { large?: boolean; fields?: Field[] }

interface DataState extends Snapshot {
  dataset: number
  revision: number
  setData: (source: Record<string, unknown>[] | ImportedSheet | null) => Promise<boolean>
  applyCombination: (sheet: ImportedSheet, revision: number) => Promise<void>
  applyScale: (rule: ScaleRule | ScaleRule[], replace?: boolean) => Promise<void>
  saveResults: (entry: Entry, columns: DerivedColumn[]) => Promise<string[]>
  applyRandom: (preview: RandomPreview) => Promise<void>
  applyExperiment: (preview: ExperimentPreview, layout: Layout) => Promise<void>
  convert: (shape: Shape) => Promise<void>
  restoreSource: () => Promise<void>
  updateData: (cols: Variable[], fields?: Field[]) => Promise<void>
  addNewVar: (name: string, expression: string, seed?: number) => Promise<void>
  setFilterExpression: (expression: string, seed?: number) => Promise<void>
  setReport: (items: ReportItem[]) => void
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
  function saveReport(report: ReportItem[], reportDirty = !!report.length) {
    const previous = get()
    const { study, temporary } = previous
    const studyId = study?.id ?? null
    if (report.some((item) => item.study !== studyId))
      throw new Error(
        tx('数据已更换，请重新生成结果', 'The dataset changed. Generate the result again.'),
      )
    const draft = { report, reportDirty, reportVersion: shortId() }
    set({ ...draft, reportNotice: temporary ? reportStorageWarning() : undefined })
    if (!temporary)
      void storeReport(previous, draft).catch(() => {
        const state = get()
        if (state.reportVersion === draft.reportVersion)
          set({ reportNotice: reportStorageWarning(), reportVersion: previous.reportVersion })
      })
  }
  return {
    ...empty,
    dataset: 0,
    revision: 0,
    async setData(raw) {
      if (raw === null) {
        const { temporary } = get()
        if (!temporary) await clearSnapshot(get())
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
      const {
        rows: data,
        cols,
        fields,
        large = false,
      }: ImportedSheet = Array.isArray(raw) ? prepareRows(raw) : raw
      await save(
        data,
        cols,
        { ...newStudy(data, cols), fields },
        { replace: true, base: null, isLargeData: large },
      )
      return true
    },
    async applyCombination({ rows, cols, fields, large }, revision) {
      const { newStudy } = await loadRecipe()
      const state = get()
      if (!state.study || state.revision !== revision)
        throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
      // The old steps refer to the input rows. Keep calculated values and start a new recipe.
      const { id, recipe } = state.study
      const combined = newStudy(rows, cols, recipe.filter)
      combined.recipe.seed = recipe.seed
      return save(
        rows,
        cols,
        { ...combined, id, revision: state.study.revision + 1, fields },
        { base: null, isLargeData: large ?? state.isLargeData },
      )
    },
    async applyScale(input, replace = false) {
      const [{ replaySteps, sourceRows }, { addScales, validateScoreNames }] = await Promise.all([
        loadRecipe(),
        import('../lib/study/score'),
      ])
      const { data, dataCols, base, recipe, revise } = current()
      const rules = Array.isArray(input) ? input : [input]
      const steps = recipe.steps.slice()
      let changed = false
      if (replace) validateScoreNames(dataCols, rules, true)
      for (const rule of rules) {
        const step = { kind: 'score' as const, rule }
        const index =
          replace && dataCols.some((c) => c.name === rule.name && c.scored?.scale === rule.name)
            ? recipe.steps.findLastIndex((s) => s.kind === 'score' && s.rule.name === rule.name)
            : -1
        if (index < 0) steps.push(step)
        else {
          steps[index] = step
          changed = true
        }
      }
      const next = { ...revise({ ...recipe, steps }), lastScales: rules.map((r) => r.name) }
      if (replace) {
        if (!changed)
          throw new Error(tx('请确认要修订的计分列', 'Select the score column to update'))
        const result = replaySteps(base ?? sourceRows(data, recipe), next.recipe, recipe)
        return save(result.data, result.columns, { ...next, inverse: result.inverse })
      }
      const result = addScales(data, dataCols, rules)
      return save(result.data, result.columns, next)
    },
    async saveResults(entry, columns) {
      const { alignResults, appendResults } = await import('../lib/study/resultColumns')
      const state = current()
      const { data, dataCols, recipe, revise } = state
      if (entry.study !== state.study?.id || entry.revision !== state.study.revision)
        throw new Error(tx('数据已变更，请重新计算', 'The data changed. Run the analysis again.'))
      const step = alignResults(state, entry.id, columns)
      const result = appendResults(data, dataCols, step)
      await save(result.data, result.columns, revise({ ...recipe, steps: [...recipe.steps, step] }))
      return step.columns.map((column) => column.name)
    },
    async applyRandom({ step, revision, allocation }) {
      const { addRandomColumn } = await import('../lib/study/randomization')
      const state = current()
      const { data, dataCols, recipe, revise } = state
      if (
        revision !== state.revision ||
        step.filter !== recipe.filter ||
        step.filterSeed !== recipe.seed
      )
        throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
      const result = addRandomColumn(data, dataCols, step.name, allocation.values)
      return save(
        result.data,
        result.columns,
        revise({ ...recipe, steps: [...recipe.steps, step] }),
      )
    },
    async applyExperiment(preview, layout) {
      const [{ aggregateTable, materialize }, { sourceRows }] = await Promise.all([
        import('../lib/study/experiment'),
        loadRecipe(),
      ])
      const { data, base, recipe, revise, revision } = current()
      const { step, result, names } = preview
      if (
        preview.historical ||
        preview.revision !== revision ||
        recipe.filter !== step.filter ||
        recipe.seed !== step.seed
      )
        throw new Error(tx('数据已变更，请重新预览', 'The data changed. Refresh the preview.'))
      const table = materialize(aggregateTable(result, step, layout, names))
      const next = revise({
        ...recipe,
        filter: '',
        seed: 2026,
        steps: [...recipe.steps, { ...step, layout }],
      })
      return save(
        table.data,
        table.columns,
        { ...next, inverse: undefined, lastScales: undefined },
        { base: base ?? sourceRows(data, recipe) },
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
        { ...next, inverse: undefined, lastScales: undefined },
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
    async setFilterExpression(expression, seed = dateSeed()) {
      const { applyFilter } = await loadPipeline()
      const { data, dataCols, unfiltered, temporary, recipe, revise } = current()
      const study = revise({ ...recipe, filter: expression, seed })
      if (!unfiltered) return save(data, dataCols, study)
      const dataRows = applyFilter(dataCols, unfiltered, expression, seed)
      if (!temporary) await storeFilter(get(), study)
      set((state) => ({
        study,
        dataRows,
        filterExpression: expression,
        revision: state.revision + 1,
      }))
    },
    async addNewVar(rawName, expression, seed = dateSeed()) {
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
      saveReport(items)
    },
    markExported() {
      saveReport(get().report, false)
    },
  }
})

// Zustand retains the initial snapshot. Restore later so replaced data can be collected.
await restore().then(
  (snapshot) => useData.setState({ ...snapshot, revision: snapshot.study?.revision ?? 0 }),
  () => useData.setState({ temporary: true }),
)
