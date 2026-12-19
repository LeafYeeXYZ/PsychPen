import { lazy } from 'react'

import { PLOTS_SUB_PAGES_LABELS, useNav, PLOTS_SUB_PAGES_MAP } from '../../hooks/useNav'
import { Workspace } from './Workspace'
const pages = {
  [PLOTS_SUB_PAGES_LABELS.BASIC_BOX_PLOT]: lazy(() =>
    import('../plots/BasicBoxPlot').then((m) => ({ default: m.BasicBoxPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.BASIC_SCATTER_PLOT]: lazy(() =>
    import('../plots/BasicScatterPlot.tsx').then((m) => ({ default: m.BasicScatterPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.THREE_D_SCATTER_PLOT]: lazy(() =>
    import('../plots/ThreeDScatterPlot.tsx').then((m) => ({ default: m.ThreeDScatterPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.BASIC_LINE_PLOT]: lazy(() =>
    import('../plots/BasicLinePlot.tsx').then((m) => ({ default: m.BasicLinePlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.WORD_CLOUD_PLOT]: lazy(() =>
    import('../plots/WordCloudPlot.tsx').then((m) => ({ default: m.WordCloudPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.STACK_LINE_PLOT]: lazy(() =>
    import('../plots/StackLinePlot.tsx').then((m) => ({ default: m.StackLinePlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.THREE_D_BAR_PLOT]: lazy(() =>
    import('../plots/ThreeDBarPlot.tsx').then((m) => ({ default: m.ThreeDBarPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.PARALLEL_LINE_PLOT]: lazy(() =>
    import('../plots/ParallelLinePlot.tsx').then((m) => ({ default: m.ParallelLinePlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.BASIC_PIE_PLOT]: lazy(() =>
    import('../plots/BasicPiePlot.tsx').then((m) => ({ default: m.BasicPiePlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.BASIC_BAR_PLOT]: lazy(() =>
    import('../plots/BasicBarPlot.tsx').then((m) => ({ default: m.BasicBarPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.GROUPED_BAR_PLOT]: lazy(() =>
    import('../plots/GroupedBarPlot.tsx').then((m) => ({ default: m.GroupedBarPlot })),
  ),
  [PLOTS_SUB_PAGES_LABELS.QQ_PLOT]: lazy(() =>
    import('../plots/QQPlot.tsx').then((m) => ({ default: m.QQPlot })),
  ),
}
export function PlotsView() {
  const active = useNav((s) => s.activePlotsViewSubPage)
  const change = useNav((s) => s.setPlotsViewSubPage)
  const Current = pages[active]
  return (
    <Workspace groups={PLOTS_SUB_PAGES_MAP} active={active} onChange={change}>
      <Current />
    </Workspace>
  )
}
