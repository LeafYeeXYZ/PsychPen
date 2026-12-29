import { create } from 'zustand'

import { tx } from '../lib/locale'
import { normalizePlotPage } from '../lib/plots/options'
import { useData } from './useData'
import { PLOTS_SUB_PAGES_LABELS, useNav } from './useNav'

interface PlotRequest {
  page: PLOTS_SUB_PAGES_LABELS
  values: Record<string, unknown>
  signal: AbortSignal
  complete: () => void
  fail: (error: unknown) => void
}

export const usePlotRequest = create<{
  sequence: number
  pending?: PlotRequest
  current?: { plotId: string; page: PLOTS_SUB_PAGES_LABELS; values: object }
}>()(() => ({
  sequence: 0,
}))

const unsubscribePage = useNav.subscribe((next, prev) => {
  if (
    next.activeMainPage !== prev.activeMainPage ||
    next.activePlotsViewSubPage !== prev.activePlotsViewSubPage
  )
    usePlotRequest.setState({ current: undefined })
})
const unsubscribeRows = useData.subscribe((next, prev) => {
  if (next.revision !== prev.revision) usePlotRequest.setState({ current: undefined })
})

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribePage()
    unsubscribeRows()
    usePlotRequest.getState().pending?.fail(new Error(tx('绘图页面已更新', 'Plot view updated')))
  })

/**
 * Supersedes any pending request and resolves once the target page generates the plot.
 * 取代尚未完成的请求，待目标页面生成图表后才返回成功。
 */
export function requestPlot(
  inputPage: PLOTS_SUB_PAGES_LABELS,
  values: Record<string, unknown>,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    const normalized = normalizePlotPage({ page: inputPage })
    const page = Object.values(PLOTS_SUB_PAGES_LABELS).find(
      (id) =>
        normalized &&
        typeof normalized === 'object' &&
        'page' in normalized &&
        normalized.page === id,
    )
    if (!page) throw new Error(tx('未知图形', 'Unknown plot.'))
    signal.throwIfAborted()
    usePlotRequest
      .getState()
      .pending?.fail(new Error(tx('已切换到新的绘图请求', 'A new plot request has started')))
    const controller = new AbortController()
    const combined = AbortSignal.any([signal, controller.signal])
    const fail = (error: unknown) => controller.abort(error)
    const timer = setTimeout(
      () => fail(new Error(tx('绘图超时，请重试', 'Plot timed out. Try again'))),
      120_000,
    )
    const unsubscribeNav = useNav.subscribe((state) => {
      if (state.activeMainPage !== '绘图' || state.activePlotsViewSubPage !== page)
        fail(new Error(tx('已离开绘图页面', 'Plot view closed')))
    })
    const unsubscribeData = useData.subscribe((next, previous) => {
      if (next.revision !== previous.revision)
        fail(new Error(tx('数据已更改，请重新绘图', 'Data changed. Redraw the plot')))
    })
    function finish() {
      clearTimeout(timer)
      combined.removeEventListener('abort', finish)
      unsubscribeNav()
      unsubscribeData()
      if (usePlotRequest.getState().pending?.signal === combined)
        usePlotRequest.setState({ pending: undefined })
      if (combined.aborted) reject(combined.reason)
      else resolve()
    }
    combined.addEventListener('abort', finish)
    usePlotRequest.setState(({ sequence }) => ({
      sequence: sequence + 1,
      current: undefined,
      pending: { page, values, signal: combined, complete: finish, fail },
    }))
    useNav.setState({ activeMainPage: '绘图', activePlotsViewSubPage: page })
  })
}
