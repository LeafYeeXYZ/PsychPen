import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import {
  analysisOutput,
  type AnalysisResult,
  type AnalysisOutput,
} from '../lib/calculates/analysisResult'
import { trackTask } from '../lib/calculates/task'
import { tx } from '../lib/locale'
import { validateForm } from '../lib/records/parameters'
import { entryOf, type Completed, type Entry } from '../lib/records/report'
import { checkReverse } from '../lib/study/score'
import { yieldToPaint } from '../lib/utils'
import type { DataRow } from '../types'
import { useData } from './useData'
import { useNav, STATISTICS_SUB_PAGES_LABELS } from './useNav'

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

export function analysisEntry(result: Completed) {
  const { study, dataRows, dataCols } = useData.getState()
  if (!study) return
  useAnalysisState.setState(({ recent }) => ({
    recent: [result.method, ...recent.filter((name) => name !== result.method)].slice(0, 5),
  }))
  let columns: string[] = []
  try {
    columns = validateForm(result.method, result.values, dataCols).columns
  } catch {
    // Results from forms without a matching assistant schema still belong in the report.
  }
  return entryOf(result, columns, study, dataRows)
}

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

export type Calculate<T> = (
  rows: DataRow[],
  values: T,
  signal: AbortSignal,
) => AnalysisResult | Promise<AnalysisResult>

/**
 * Runs the form analysis and discards results if the method or data changes.
 * 执行表单提交的分析，若方法或数据已变更则丢弃结果。
 */
export function useAnalysis<T extends object>(calculate: Calculate<T>) {
  const [disabled, setDisabled] = useState(false)
  const active = useRef<AbortController | null>(null)
  const initialValues: Partial<T> = useAnalysisState((s) => s.initialValues)
  useEffect(() => () => active.current?.abort(), [])
  async function run(values: T) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    const { dataRows, isLargeData } = useData.getState()
    setDisabled(true)
    const start = Date.now()
    let notice = { startedAt: start, label: tx('正在计算', 'Running analysis') }
    useAnalysisState.setState({
      report: '',
      chart: undefined,
      attachment: undefined,
      tables: undefined,
      entry: undefined,
      notice,
    })
    const isCurrent = () => useAnalysisState.getState().notice === notice
    const untrack = trackTask(signal, (label) => {
      if (!isCurrent() || signal.aborted || label === notice.label) return
      notice = { ...notice, label }
      useAnalysisState.setState({ notice })
    })
    try {
      if (isLargeData) await yieldToPaint(signal)
      signal.throwIfAborted()
      if (
        useNav.getState().activeStatisticsViewSubPage ===
          STATISTICS_SUB_PAGES_LABELS.ITEM_ANALYSIS &&
        'reverse' in values &&
        Array.isArray(values.reverse)
      )
        checkReverse(values.reverse, useData.getState().dataCols)
      const output = analysisOutput(await calculate(dataRows, values, signal))
      if (signal.aborted || !isCurrent()) return
      const nav = useNav.getState()
      const entry =
        nav.activeMainPage === '统计'
          ? analysisEntry({ ...output, method: nav.activeStatisticsViewSubPage, values })
          : undefined
      useAnalysisState.setState({ ...output, entry, initialValues: values, notice: undefined })
    } catch (error) {
      if (isCurrent()) {
        const message = signal.aborted
          ? tx('已取消计算', 'Analysis cancelled')
          : error instanceof Error
            ? error.message
            : tx('数据处理失败', 'Data processing failed')
        useAnalysisState.setState({ notice: message })
      }
    } finally {
      untrack()
      active.current = null
      setDisabled(false)
    }
  }
  return {
    disabled,
    initialValues,
    onFinish: (values: T) => void run(values),
    cancel: () => active.current?.abort(),
  }
}
