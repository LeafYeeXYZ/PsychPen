import { useAnalysisState } from '../hooks/useAnalysisState'
import { useNav } from '../hooks/useNav'
import { usePlotRequest } from '../hooks/usePlotRequest'
import { useUtility } from '../hooks/useUtility'
import { getLanguage } from '../lib/locale'
import { menuName } from '../lib/menu'

function pageName(nav: ReturnType<typeof useNav.getState>) {
  if (getLanguage() === 'zh') return nav.currentPageInfo()
  const pages = {
    数据: undefined,
    统计: nav.activeStatisticsViewSubPage,
    变量: nav.activeVariableViewSubPage,
    工具: nav.activeToolsViewSubPage,
    绘图: nav.activePlotsViewSubPage,
  }
  const detail = pages[nav.activeMainPage]
  const main = menuName(nav.activeMainPage)
  return detail ? main + ' / ' + menuName(detail) : main
}

/**
 * Detect workspace changes while ignoring periodic demo samples.
 * 检测工作区变化，忽略动态演示的定时抽样。
 */
export function captureWorkspace() {
  const nav = useNav.getState()
  const analysis = useAnalysisState.getState()
  const plot = usePlotRequest.getState()
  const { inputs, demo } = useUtility.getState()
  return {
    page: pageName(nav),
    currentResult: analysis.report
      ? ('统计结果' as const)
      : plot.current
        ? ('图表' as const)
        : undefined,
    changed: () => {
      const next = useUtility.getState()
      return (
        nav !== useNav.getState() ||
        analysis !== useAnalysisState.getState() ||
        plot !== usePlotRequest.getState() ||
        inputs !== next.inputs ||
        demo?.population !== next.demo?.population ||
        demo?.running !== next.demo?.running ||
        demo?.speed !== next.demo?.speed ||
        demo?.scores !== next.demo?.scores
      )
    },
  }
}
