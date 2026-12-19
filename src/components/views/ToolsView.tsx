import { lazy } from 'react'

import { TOOLS_VIEW_SUB_PAGES_LABELS, useNav } from '../../hooks/useNav'
import { Workspace } from './Workspace'
const pages = {
  [TOOLS_VIEW_SUB_PAGES_LABELS.NORMAL_DISTRIBUTION]: lazy(() =>
    import('../tools/Distribution.tsx').then((m) => ({ default: m.NormalDistribution })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.T_DISTRIBUTION]: lazy(() =>
    import('../tools/Distribution.tsx').then((m) => ({ default: m.TDistribution })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE]: lazy(() =>
    import('../tools/StatisticToPvalue.tsx').then((m) => ({ default: m.StatisticToPvalue })),
  ),
}
export function ToolsView() {
  const active = useNav((s) => s.activeToolsViewSubPage)
  const change = useNav((s) => s.setToolsViewSubPage)
  const Current = pages[active]
  return (
    <Workspace
      groups={{ 统计工具: Object.values(TOOLS_VIEW_SUB_PAGES_LABELS) }}
      active={active}
      onChange={change}
    >
      <Current />
    </Workspace>
  )
}
