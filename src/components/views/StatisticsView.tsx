import { lazy } from 'react'

import { STATISTICS_SUB_PAGES_LABELS, useNav, STATISTICS_SUB_PAGES_MAP } from '../../hooks/useNav'
import { Workspace } from './Workspace'
const TTest = lazy(() => import('../statistics/TTest').then((m) => ({ default: m.TTest })))
const pages = {
  [STATISTICS_SUB_PAGES_LABELS.DESCRIPTION]: lazy(() =>
    import('../statistics/Description.tsx').then((m) => ({ default: m.Description })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ONE_SAMPLE_T_TEST]: () => <TTest kind="one" />,
  [STATISTICS_SUB_PAGES_LABELS.TWO_SAMPLE_T_TEST]: () => <TTest kind="independent" />,
  [STATISTICS_SUB_PAGES_LABELS.PEER_SAMPLE_T_TEST]: () => <TTest kind="paired" />,
  [STATISTICS_SUB_PAGES_LABELS.WELCH_T_TEST]: () => <TTest kind="welch" />,
  [STATISTICS_SUB_PAGES_LABELS.ONE_WAY_ANOVA]: lazy(() =>
    import('../statistics/OneWayANOVA.tsx').then((m) => ({ default: m.OneWayANOVA })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.PEER_ANOVA]: lazy(() =>
    import('../statistics/PeerANOVA.tsx').then((m) => ({ default: m.PeerANOVA })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.KOLMOGOROV_SMIRNOV_TEST]: lazy(() =>
    import('../statistics/KolmogorovSmirnovTest.tsx').then((m) => ({
      default: m.KolmogorovSmirnovTest,
    })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.KURTOSIS_SKEWNESS]: lazy(() =>
    import('../statistics/KurtosisSkewness.tsx').then((m) => ({ default: m.KurtosisSkewness })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.LEVENE_TEST]: lazy(() =>
    import('../statistics/LeveneTest.tsx').then((m) => ({ default: m.LeveneTest })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.PEARSON_CORRELATION_TEST]: lazy(() =>
    import('../statistics/PearsonCorrelationTest.tsx').then((m) => ({
      default: m.PearsonCorrelationTest,
    })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ONE_LINEAR_REGRESSION]: lazy(() =>
    import('../statistics/OneLinearRegression.tsx').then((m) => ({
      default: m.OneLinearRegression,
    })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MULTI_LINEAR_REGRESSION]: lazy(() =>
    import('../statistics/MultiLinearRegression.tsx').then((m) => ({
      default: m.MultiLinearRegression,
    })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CORR_RELIABILITY]: lazy(() =>
    import('../statistics/CorrReliability.tsx').then((m) => ({ default: m.CorrReliability })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.HALF_RELIABILITY]: lazy(() =>
    import('../statistics/HalfReliability.tsx').then((m) => ({ default: m.HalfReliability })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.HOMO_RELIABILITY]: lazy(() =>
    import('../statistics/HomoReliability.tsx').then((m) => ({ default: m.HomoReliability })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.SIMPLE_MEDIATOR_TEST]: lazy(() =>
    import('../statistics/SimpleMediatorTest.tsx').then((m) => ({ default: m.SimpleMediatorTest })),
  ),
}
export function StatisticsView() {
  const active = useNav((s) => s.activeStatisticsViewSubPage)
  const change = useNav((s) => s.setStatisticsViewSubPage)
  const Current = pages[active]
  return (
    <Workspace groups={STATISTICS_SUB_PAGES_MAP} active={active} onChange={change}>
      <Current />
    </Workspace>
  )
}
