import { useAnalysisState } from '../hooks/useAnalysis'
import { useNav } from '../hooks/useNav'
import { usePlotRequest } from '../hooks/usePlotRequest'
import { useUtility } from '../hooks/useUtility'

/** 只采集当时的工作区引用。动态演示的定时抽样不会打断一轮对话。 */
export function captureWorkspace() {
  const nav = useNav.getState()
  const analysis = useAnalysisState.getState()
  const plot = usePlotRequest.getState()
  const { inputs, demo } = useUtility.getState()
  return {
    page: nav.currentPageInfo(),
    currentResult: analysis.report
      ? ('统计报告' as const)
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
