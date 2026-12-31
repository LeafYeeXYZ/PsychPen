import { create } from 'zustand'

import type { AnalysisOutput } from '../lib/calculates/analysisResult'
import type { Entry } from '../lib/records/report'
import { useData } from './useData'
import { useNav, type STATISTICS_SUB_PAGES_LABELS } from './useNav'

interface AnalysisState extends AnalysisOutput {
  entry?: Entry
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
    tables: result?.tables,
    entry: result?.entry,
    notice: undefined,
    initialValues: result?.initialValues ?? {},
  })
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
    setCurrentResult()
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

export function showAnalysis({
  method,
  values,
  report,
  chart,
  attachment,
  tables,
  entry,
}: Analysis) {
  useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: method })
  useAnalysisState.setState((s) => ({
    initialValues: values,
    report,
    chart,
    attachment,
    tables,
    entry,
    notice: undefined,
    version: s.version + 1,
  }))
}
