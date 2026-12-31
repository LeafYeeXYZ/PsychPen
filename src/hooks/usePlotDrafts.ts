import type { PlotValues } from '../lib/plots/form'
import { useData } from './useData'
import type { PLOTS_SUB_PAGES_LABELS as Page } from './useNav'

interface Draft {
  revision: number
  values: PlotValues
  applied?: PlotValues
  resultId?: string
  dirty: boolean
}
// Keep only column names and settings. Do not retain samples, render trees or object URLs.
const drafts = new Map<Page, Draft>()
export function readDraft(page: Page) {
  return drafts.get(page)
}
export function storeDraft(page: Page, draft: Draft) {
  if (useData.getState().revision === draft.revision) drafts.set(page, draft)
}
const unsubscribe = useData.subscribe((next, previous) => {
  if (next.revision === previous.revision) return
  if (next.dataset !== previous.dataset || !next.data) drafts.clear()
  else
    for (const [page, draft] of drafts) {
      drafts.set(page, { revision: next.revision, values: draft.values, dirty: true })
    }
})
if (import.meta.hot) import.meta.hot.dispose(unsubscribe)
