import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import {
  analysisOutput,
  type AnalysisResult,
  type AnalysisOutput,
} from '../lib/calculates/analysisResult'
import { trackTask } from '../lib/calculates/task'
import { tx } from '../lib/locale'
import { checkReverse } from '../lib/study/score'
import { yieldToPaint } from '../lib/utils'
import type { DataRow } from '../types'
import { remember } from './records'
import { useData } from './useData'
import { useNav, STATISTICS_SUB_PAGES_LABELS } from './useNav'

interface AnalysisState extends AnalysisOutput {
  recordId?: string
  notice?: string | { startedAt: number; label: string }
  initialValues: object
  version: number
}

export const useAnalysisState = create<AnalysisState>(() => ({
  report: '',
  initialValues: {},
  version: 0,
}))

function resetAnalysis() {
  useAnalysisState.setState({
    report: '',
    chart: undefined,
    attachment: undefined,
    tables: undefined,
    recordId: undefined,
    notice: undefined,
    initialValues: {},
  })
}

// 在切换方法和数据的同一时刻作废报告，避免连续工具调用读到上一页的结果。
const unsubscribeNav = useNav.subscribe((next, prev) => {
  if (
    next.activeMainPage !== prev.activeMainPage ||
    next.activeToolsViewSubPage !== prev.activeToolsViewSubPage ||
    next.activeStatisticsViewSubPage !== prev.activeStatisticsViewSubPage
  )
    resetAnalysis()
})
const unsubscribeData = useData.subscribe((next, prev) => {
  if (next.revision !== prev.revision) resetAnalysis()
})

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribeNav()
    unsubscribeData()
  })

export interface Analysis extends AnalysisOutput {
  recordId?: string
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
  recordId,
}: Analysis) {
  useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: method })
  useAnalysisState.setState((s) => ({
    initialValues: values,
    report,
    chart,
    attachment,
    tables,
    recordId,
    notice: undefined,
    version: s.version + 1,
  }))
}

export type Calculate<T> = (
  rows: DataRow[],
  values: T,
  signal: AbortSignal,
) => AnalysisResult | Promise<AnalysisResult>

/** 页面手动提交和助手使用同一报告函数。离开当前方法后，异步任务不能写回旧报告。 */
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
      recordId: undefined,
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
      const recordId =
        nav.activeMainPage === '统计'
          ? remember(
              { ...output, method: nav.activeStatisticsViewSubPage, values },
              'manual',
              signal,
            )
          : undefined
      useAnalysisState.setState({ ...output, recordId, initialValues: values, notice: undefined })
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
