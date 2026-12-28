import { create } from 'zustand'

import { version } from '../../package.json'
import type { PlotValues } from '../lib/plots/form'
import { plotColumns } from '../lib/plots/generate'
import type { PlotSpec } from '../lib/plots/schema'
import type { Entry } from '../lib/records/archive'
import { useData } from './useData'
import type { PLOTS_SUB_PAGES_LABELS as Page } from './useNav'

interface Draft {
  revision: number
  values: PlotValues
  applied?: PlotValues
  dirty: boolean
}
export type PlotSource = Pick<
  Entry,
  'recipe' | 'study' | 'revision' | 'created' | 'app' | 'columns' | 'inputRows' | 'complete'
> & { page: Page }
export interface SavedPlot {
  source: PlotSource
  key: string
  revision: number
  spec: PlotSpec
  title: string
}

// Keep only column names and settings. Do not retain samples, render trees or object URLs.
const drafts = new Map<Page, Draft>()
export const useSavedPlots = create<{ plots: SavedPlot[] }>()(() => ({ plots: [] }))
export function readDraft(page: Page) {
  return drafts.get(page)
}
export function storeDraft(page: Page, draft: Draft) {
  if (useData.getState().revision === draft.revision) drafts.set(page, draft)
}
export function addPlot(spec: PlotSpec, title: string, revision: number) {
  const state = useData.getState()
  const { study, dataRows, dataCols } = state
  if (state.revision !== revision || !study) return false
  const { plots } = useSavedPlots.getState()
  if (plots.some((p) => JSON.stringify(p.spec) === JSON.stringify(spec))) return false
  const names = plotColumns(spec)
  const source: PlotSource = {
    page: spec.page,
    recipe: study.recipe,
    study: study.id,
    revision: study.revision,
    created: Date.now(),
    app: version,
    columns: dataCols.map((c) => c.name).filter((c) => names.has(c)),
    inputRows: dataRows.length,
  }
  useSavedPlots.setState({
    plots: [...plots, { key: 'plot-' + crypto.randomUUID(), revision, spec, title, source }],
  })
  return true
}
export function removePlot(key: string) {
  useSavedPlots.setState((state) => ({ plots: state.plots.filter((p) => p.key !== key) }))
}
const unsubscribe = useData.subscribe((next, previous) => {
  if (next.revision === previous.revision) return
  useSavedPlots.setState({ plots: [] })
  if (next.dataset !== previous.dataset || !next.data) drafts.clear()
  else
    for (const [page, draft] of drafts) {
      drafts.set(page, { revision: next.revision, values: draft.values, dirty: true })
    }
})
if (import.meta.hot) import.meta.hot.dispose(unsubscribe)
