import { lazy, use } from 'react'

import { TOOLS_VIEW_SUB_PAGES_LABELS, WorkspaceNav } from '../../hooks/useNav'
import { useUtility } from '../../hooks/useUtility'

const pages = {
  [TOOLS_VIEW_SUB_PAGES_LABELS.SUMMARY]: lazy(() =>
    import('../tools/Summary').then((m) => ({ default: m.Summary })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.EFFECTS]: lazy(() =>
    import('../tools/Effects').then((m) => ({ default: m.Effects })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.POWER]: lazy(() =>
    import('../tools/Power').then((m) => ({ default: m.Power })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.NORMAL_DISTRIBUTION]: lazy(() =>
    import('../tools/Distribution.tsx').then((m) => ({ default: m.NormalDistribution })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.T_DISTRIBUTION]: lazy(() =>
    import('../tools/Distribution.tsx').then((m) => ({ default: m.TDistribution })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.CENTRAL_LIMIT]: lazy(() =>
    import('../tools/Sampling').then((m) => ({ default: m.CentralLimit })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.CONFIDENCE]: lazy(() =>
    import('../tools/Sampling').then((m) => ({ default: m.Confidence })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.HYPOTHESIS]: lazy(() =>
    import('../tools/Hypothesis').then((m) => ({ default: m.Hypothesis })),
  ),
  [TOOLS_VIEW_SUB_PAGES_LABELS.STATISTIC_TO_PVALUE]: lazy(() =>
    import('../tools/StatisticToPvalue.tsx').then((m) => ({ default: m.StatisticToPvalue })),
  ),
}
export function ToolsView() {
  const active = use(WorkspaceNav).activeToolsViewSubPage
  const Current = pages[active]
  const revision = useUtility((s) => s.revision)
  return <Current key={revision} />
}
