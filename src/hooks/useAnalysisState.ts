import { create } from 'zustand'

import type { AnalysisOutput } from '../lib/calculates/analysisResult'
import { menuName } from '../lib/menu'
import type { Entry, SavedCalculation } from '../lib/records/report'
import { shortId } from '../lib/utils'
import { useData } from './useData'
import {
  useNav,
  type STATISTICS_SUB_PAGES_LABELS,
  type TOOLS_VIEW_SUB_PAGES_LABELS,
} from './useNav'

interface AnalysisState extends AnalysisOutput {
  entry?: Entry
  calculation?: SavedCalculation
  notice?: string | { startedAt: number; label: string }
  recent: STATISTICS_SUB_PAGES_LABELS[]
  initialValues: object
  version: number
}

export const useAnalysisState = create<AnalysisState>(() => ({
  report: '',
  initialValues: {},
  version: 0,
  recent: [],
}))

function setCurrentResult(result?: AnalysisState) {
  useAnalysisState.setState({
    report: result?.report ?? '',
    chart: result?.chart,
    attachment: result?.attachment,
    derived: result?.derived,
    tables: result?.tables,
    entry: result?.entry,
    calculation: undefined,
    notice: undefined,
    initialValues: result?.initialValues ?? {},
  })
}

export function invalidateCalculation(page: TOOLS_VIEW_SUB_PAGES_LABELS) {
  const nav = useNav.getState()
  if (nav.activeMainPage !== '工具' || nav.activeToolsViewSubPage !== page) return
  const { calculation, notice } = useAnalysisState.getState()
  if (calculation || typeof notice === 'string') setCurrentResult()
}

// Keep the completed result off the active workspace while plots or tools are open.
let suspended: AnalysisState | undefined
const unsubscribeNav = useNav.subscribe((next, prev) => {
  const methodChanged = next.activeStatisticsViewSubPage !== prev.activeStatisticsViewSubPage
  if (methodChanged) suspended = undefined
  if (next.activeMainPage === prev.activeMainPage) {
    if (
      (next.activeMainPage === '统计' && methodChanged) ||
      (next.activeMainPage === '工具' &&
        next.activeToolsViewSubPage !== prev.activeToolsViewSubPage)
    )
      setCurrentResult()
    return
  }
  if (prev.activeMainPage === '统计' && !methodChanged) {
    const current = useAnalysisState.getState()
    suspended = current.report ? current : undefined
  }
  setCurrentResult(next.activeMainPage === '统计' ? suspended : undefined)
  if (next.activeMainPage === '统计') suspended = undefined
})
const unsubscribeData = useData.subscribe((next, prev) => {
  if (next.dataset !== prev.dataset) useAnalysisState.setState({ recent: [] })
  if (next.revision !== prev.revision) {
    suspended = undefined
    const current = useAnalysisState.getState()
    const step = next.study?.recipe.steps.at(-1)
    // Appending the displayed scores leaves all analysis inputs unchanged.
    if (
      step?.kind === 'analysis' &&
      step !== prev.study?.recipe.steps.at(-1) &&
      current.entry?.id === step.result &&
      current.derived &&
      next.study
    ) {
      useAnalysisState.setState({
        derived: undefined,
        entry: { ...current.entry, revision: next.study.revision },
      })
    } else setCurrentResult()
  }
})

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribeNav()
    unsubscribeData()
  })

export interface Analysis extends AnalysisOutput {
  entry?: Entry
  method: STATISTICS_SUB_PAGES_LABELS
  values: object
}

export function calculationOf(
  page: TOOLS_VIEW_SUB_PAGES_LABELS,
  output: AnalysisOutput,
): SavedCalculation {
  return {
    id: shortId(),
    study: useData.getState().study?.id ?? null,
    title: output.tables?.[0]?.title ?? menuName(page),
    report: output.report,
    tables: output.tables,
  }
}

export function showCalculation(
  page: TOOLS_VIEW_SUB_PAGES_LABELS,
  values: object,
  output: AnalysisOutput,
) {
  useNav.setState({ activeMainPage: '工具', activeToolsViewSubPage: page })
  useAnalysisState.setState((s) => ({
    initialValues: values,
    report: output.report,
    tables: output.tables,
    chart: undefined,
    attachment: undefined,
    derived: undefined,
    entry: undefined,
    calculation: calculationOf(page, output),
    notice: undefined,
    version: s.version + 1,
  }))
}

export function showAnalysis({
  method,
  values,
  report,
  chart,
  attachment,
  derived,
  tables,
  entry,
}: Analysis) {
  useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: method })
  useAnalysisState.setState((s) => ({
    initialValues: values,
    report,
    chart,
    attachment,
    derived: derived ?? (entry && s.entry?.id === entry.id ? s.derived : undefined),
    tables,
    entry,
    calculation: undefined,
    notice: undefined,
    version: s.version + 1,
  }))
}
