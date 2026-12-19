import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'

import { sleep } from '../lib/utils'
import type { DataRow } from '../types'
import { useData } from './useData'
import { useNav, type STATISTICS_SUB_PAGES_LABELS } from './useNav'
import { showProcessing } from './useProcessing'
import { useStates } from './useStates'

interface AnalysisState {
  report: string
  initialValues: object
  version: number
}

export const useAnalysisState = create<AnalysisState>(() => ({
  report: '',
  initialValues: {},
  version: 0,
}))

function resetAnalysis() {
  useAnalysisState.setState({ report: '', initialValues: {} })
}

// 在切换方法和数据的同一时刻作废报告，避免连续工具调用读到上一页的结果。
useNav.subscribe((next, prev) => {
  if (
    next.activeMainPage !== prev.activeMainPage ||
    next.activeStatisticsViewSubPage !== prev.activeStatisticsViewSubPage
  )
    resetAnalysis()
})
useData.subscribe((next, prev) => {
  if (next.revision !== prev.revision) resetAnalysis()
})

export interface Analysis {
  method: STATISTICS_SUB_PAGES_LABELS
  values: object
  report: string
}

export function showAnalysis({ method, values, report }: Analysis) {
  useNav.setState({ activeMainPage: '统计', activeStatisticsViewSubPage: method })
  useAnalysisState.setState((s) => ({ initialValues: values, report, version: s.version + 1 }))
}

type Calculate<T> = (rows: DataRow[], values: T, signal: AbortSignal) => string | Promise<string>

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
    const api = useStates.getState().messageApi
    setDisabled(true)
    useAnalysisState.setState({ report: '' })
    const current = useAnalysisState.getState()
    const hide = showProcessing(signal)
    const start = Date.now()
    try {
      if (isLargeData) await sleep()
      signal.throwIfAborted()
      const report = await calculate(dataRows, values, signal)
      if (signal.aborted || current !== useAnalysisState.getState()) return
      useAnalysisState.setState({ report, initialValues: values })
      api?.success(`数据处理完成，用时 ${Date.now() - start} 毫秒`)
    } catch (error) {
      if (!signal.aborted && current === useAnalysisState.getState())
        api?.error(error instanceof Error ? error.message : '数据处理失败')
    } finally {
      hide()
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
