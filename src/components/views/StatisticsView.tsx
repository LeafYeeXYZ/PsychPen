import { lazy, use, type ComponentType } from 'react'

import { useAnalysisState } from '../../hooks/useAnalysisState'
import { STATISTICS_SUB_PAGES_LABELS, WorkspaceNav } from '../../hooks/useNav'

const TTest = lazy(() => import('../statistics/TTest').then((m) => ({ default: m.TTest })))
const SampleTest = lazy(() =>
  import('../statistics/SampleTest').then((m) => ({ default: m.SampleTest })),
)
const group = () => import('../statistics/GroupAnalyses')
const regression = () => import('../statistics/RegressionModels')
const factors = () => import('../statistics/Factors')
const RankTest = lazy(() => group().then((m) => ({ default: m.RankTest })))
const research = () => import('../statistics/Research')
const structuralmodels = () => import('../statistics/StructuralModels')
const clustered = () => import('../statistics/ClusterModels')
const pages: Record<STATISTICS_SUB_PAGES_LABELS, ComponentType> = {
  [STATISTICS_SUB_PAGES_LABELS.PCA]: lazy(() =>
    import('../statistics/Ordination').then((m) => ({ default: m.PCA })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CLUSTERING]: lazy(() =>
    import('../statistics/Clustering').then((m) => ({ default: m.Clustering })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.DISCRIMINANT]: lazy(() =>
    import('../statistics/Discriminant').then((m) => ({ default: m.Discriminant })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CCA]: lazy(() =>
    import('../statistics/Ordination').then((m) => ({ default: m.CCA })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MULTILEVEL_MODEL]: lazy(() =>
    clustered().then((m) => ({ default: m.Multilevel })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.LINEAR_MIXED_MODEL]: lazy(() =>
    clustered().then((m) => ({ default: m.Longitudinal })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.LATENT_PROFILE]: lazy(() =>
    clustered().then((m) => ({ default: m.Profiles })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MODERATED_MEDIATION]: lazy(() =>
    structuralmodels().then((m) => ({ default: m.ModeratedMediation })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.STRUCTURAL_EQUATION_MODEL]: lazy(() =>
    structuralmodels().then((m) => ({ default: m.Structural })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ADVANCED_SEM]: lazy(() =>
    import('../statistics/AdvancedSem').then((m) => ({ default: m.AdvancedSem })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.WELCH_ANOVA]: lazy(() =>
    research().then((m) => ({ default: m.WelchAnova })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ANCOVA]: lazy(() => research().then((m) => ({ default: m.Ancova }))),
  [STATISTICS_SUB_PAGES_LABELS.MANOVA]: lazy(() => research().then((m) => ({ default: m.Manova }))),
  [STATISTICS_SUB_PAGES_LABELS.SCREENING]: lazy(() =>
    import('../statistics/Screening').then((m) => ({ default: m.Screening })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MISSING_DATA]: lazy(() =>
    import('../statistics/MissingData').then((m) => ({ default: m.MissingData })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.OUTLIERS]: lazy(() =>
    import('../statistics/Outliers').then((m) => ({ default: m.Outliers })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CORRELATION_TABLE]: lazy(() =>
    import('../statistics/CorrelationTable').then((m) => ({ default: m.CorrelationTable })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.DEMOGRAPHICS]: lazy(() =>
    import('../statistics/Demographics').then((m) => ({ default: m.Demographics })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.SHAPIRO]: lazy(() =>
    research().then((m) => ({ default: m.Shapiro })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.KENDALL]: lazy(() =>
    import('../statistics/GroupAnalyses').then((m) => ({ default: m.Kendall })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.PARTIAL_CORRELATION]: lazy(() =>
    research().then((m) => ({ default: m.PartialCorrelation })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CORRELATION_DIFFERENCE]: lazy(() =>
    research().then((m) => ({ default: m.CorrelationDifference })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.BINOMIAL]: lazy(() =>
    group().then((m) => ({ default: m.Binomial })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.SIGN_TEST]: lazy(() =>
    group().then((m) => ({ default: m.SignTest })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.COCHRAN_Q]: lazy(() =>
    import('../statistics/OmnibusTests').then((m) => ({ default: m.CochranQ })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MCNEMAR]: lazy(() =>
    research().then((m) => ({ default: m.McNemar })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.KAPPA]: lazy(() => research().then((m) => ({ default: m.Kappa }))),
  [STATISTICS_SUB_PAGES_LABELS.KENDALL_W]: lazy(() =>
    import('../statistics/AssociationShortcuts').then((m) => ({ default: m.KendallW })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ICC]: lazy(() => research().then((m) => ({ default: m.ICC }))),
  [STATISTICS_SUB_PAGES_LABELS.ITEM_ANALYSIS]: lazy(() =>
    research().then((m) => ({ default: m.Items })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.LOGISTIC]: lazy(() =>
    research().then((m) => ({ default: m.Logistic })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ROC]: lazy(() => research().then((m) => ({ default: m.ROC }))),
  [STATISTICS_SUB_PAGES_LABELS.POINT_BISERIAL]: lazy(() =>
    import('../statistics/AssociationShortcuts').then((m) => ({ default: m.PointBiserial })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.PHI]: lazy(() =>
    import('../statistics/AssociationShortcuts').then((m) => ({ default: m.Phi })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.SPEARMAN]: lazy(() =>
    group().then((m) => ({ default: m.Spearman })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.FREQUENCY]: lazy(() =>
    group().then((m) => ({ default: m.Frequency })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.TWO_PROPORTIONS]: lazy(() =>
    import('../statistics/Proportions').then((m) => ({ default: m.Proportions })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.SIGNAL_DETECTION]: lazy(() =>
    import('../statistics/SignalDetection').then((m) => ({ default: m.SignalDetection })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.CROSS_TAB]: lazy(() =>
    group().then((m) => ({ default: m.CrossTab })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MEDIAN_TEST]: lazy(() =>
    import('../statistics/OmnibusTests').then((m) => ({ default: m.MedianTest })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.TWO_SAMPLE_KS]: lazy(() =>
    import('../statistics/OmnibusTests').then((m) => ({ default: m.TwoSampleKS })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MANN_WHITNEY]: () => <RankTest kind="mann" />,
  [STATISTICS_SUB_PAGES_LABELS.WILCOXON]: () => <RankTest kind="wilcoxon" />,
  [STATISTICS_SUB_PAGES_LABELS.KRUSKAL_WALLIS]: () => <RankTest kind="kruskal" />,
  [STATISTICS_SUB_PAGES_LABELS.FRIEDMAN]: () => <RankTest kind="friedman" />,
  [STATISTICS_SUB_PAGES_LABELS.TWO_WAY_ANOVA]: lazy(() =>
    group().then((m) => ({ default: m.TwoWayAnova })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.FACTORIAL_ANOVA]: lazy(() =>
    import('../statistics/Factorial').then((m) => ({ default: m.Between })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.FACTORIAL_REPEATED_ANOVA]: lazy(() =>
    import('../statistics/Factorial').then((m) => ({ default: m.Repeated })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MIXED_ANOVA]: lazy(() =>
    group().then((m) => ({ default: m.MixedAnova })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.BLOCK_REGRESSION]: lazy(() =>
    regression().then((m) => ({ default: m.BlockRegression })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MODERATION]: lazy(() =>
    regression().then((m) => ({ default: m.Moderation })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.MULTIPLE_MEDIATION]: lazy(() =>
    regression().then((m) => ({ default: m.MultipleMediation })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.EFA]: lazy(() => factors().then((m) => ({ default: m.EFA }))),
  [STATISTICS_SUB_PAGES_LABELS.CFA]: lazy(() => factors().then((m) => ({ default: m.CFA }))),
  [STATISTICS_SUB_PAGES_LABELS.DESCRIPTION]: lazy(() =>
    import('../statistics/Description.tsx').then((m) => ({ default: m.Description })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.ONE_SAMPLE_Z]: lazy(() =>
    import('../statistics/ParametricTests').then((m) => ({ default: m.OneSampleZ })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.INDEPENDENT_Z]: lazy(() =>
    import('../statistics/ParametricTests').then((m) => ({ default: m.IndependentZ })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.VARIANCE_TEST]: lazy(() =>
    import('../statistics/ParametricTests').then((m) => ({ default: m.VarianceTest })),
  ),
  [STATISTICS_SUB_PAGES_LABELS.VARIANCE_RATIO]: lazy(() =>
    import('../statistics/ParametricTests').then((m) => ({ default: m.VarianceRatio })),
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
  [STATISTICS_SUB_PAGES_LABELS.KOLMOGOROV_SMIRNOV_TEST]: () => <SampleTest kind="ks" />,
  [STATISTICS_SUB_PAGES_LABELS.KURTOSIS_SKEWNESS]: () => <SampleTest kind="kurtosis" />,
  [STATISTICS_SUB_PAGES_LABELS.LEVENE_TEST]: () => <SampleTest kind="levene" />,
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
  const active = use(WorkspaceNav).activeStatisticsViewSubPage
  const Current = pages[active]
  const version = useAnalysisState((s) => s.version)
  return <Current key={version} />
}
