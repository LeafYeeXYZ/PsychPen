import type { STATISTICS_SUB_PAGES_LABELS } from '../../src/lib/catalog'

type Method = keyof typeof STATISTICS_SUB_PAGES_LABELS
type Api = Extract<keyof typeof import('psychpen'), string>
type Coverage = [
  benchmark: string | [string, ...string[]] | { reason: string },
  api: Api,
  ...otherApis: Api[],
]

// The library-only bootstrap callback has no fixed estimator for a public benchmark.
// See packages/psychpen/tests/precision/bootstrap.py for fixed-draw checks.

export const calculationCoverage = {
  SUMMARY: [
    { reason: 'Inputs are sufficient statistics without a row-level dataset.' },
    'summaryAnalysis',
  ],
  EFFECTS: [
    {
      reason:
        'Fixed effects and degrees of freedom allow direct checks of interval coverage equations.',
    },
    'effectSize',
  ],
} satisfies Record<string, Coverage>

// Use saved method IDs so a display-name change cannot silently drop coverage.
export const methodCoverage: Record<Method, Coverage> = {
  PCA: ['PCA', 'principalComponents'],
  CLUSTERING: [['KMeansMulti', 'Hierarchical'], 'kMeans', 'hierarchicalClustering'],
  DISCRIMINANT: [['LDA', 'QDA'], 'discriminantAnalysis'],
  CCA: ['CCA', 'canonicalCorrelation'],
  DESCRIPTION: [['Describe', 'Extended'], 'describe', 'extendedDescriptives'],
  FREQUENCY: ['Frequency', 'frequencies', 'goodnessOfFit'],
  OUTLIERS: [
    {
      reason:
        'Constructed records give known tail probabilities, exact cutoff ties and singular covariance matrices.',
    },
    'outliers',
  ],
  MISSING_DATA: [
    {
      reason:
        'Little’s test needs controlled patterns and a matched likelihood fit. Check against independent and R references with the same missing cells.',
    },
    'missingData',
  ],
  BINOMIAL: ['Binomial', 'binomialTest'],
  TWO_PROPORTIONS: ['Proportions', 'twoProportionTest'],
  SIGNAL_DETECTION: [
    {
      reason:
        'Fixed four-cell counts exercise both rate boundaries and the two corrections against inverse-erf and R references.',
    },
    'signalDetection',
  ],
  CROSS_TAB: ['Independence', 'chiSquare'],
  COCHRAN_Q: ['Cochran', 'cochranQ'],
  MCNEMAR: ['McNemar', 'mcnemar'],
  SCREENING: [
    {
      reason:
        'Known runs, repeated patterns and failed attention checks require constructed responses with prespecified keys and time limits.',
    },
    'screenResponses',
  ],
  SHAPIRO: ['Shapiro', 'shapiroWilk'],
  KOLMOGOROV_SMIRNOV_TEST: ['Lilliefors', 'kolmogorovSmirnov'],
  KURTOSIS_SKEWNESS: ['Moments', 'skewnessTest', 'kurtosisTest'],
  LEVENE_TEST: ['Levene', 'levene'],
  ONE_SAMPLE_Z: ['ZOne', 'oneSampleZTest'],
  INDEPENDENT_Z: ['ZTwo', 'independentZTest'],
  VARIANCE_TEST: ['Variance', 'varianceTest'],
  VARIANCE_RATIO: ['VarianceRatio', 'varianceRatioTest'],
  ONE_SAMPLE_T_TEST: ['OneSample', 'oneSampleTTest'],
  // Permutation variants use small constructed samples with known exact tails.
  // Random draws require matched arrangements, unlike the parametric timing cases.
  TWO_SAMPLE_T_TEST: ['Student', 'independentTTest', 'independentPermutationTest'],
  PEER_SAMPLE_T_TEST: ['Paired', 'pairedTTest', 'pairedPermutationTest'],
  WELCH_T_TEST: ['Welch', 'welchTTest'],
  // Public timings cover the component tests. Fixed batches check missingness and adjustment families.
  DEMOGRAPHICS: [
    ['Student', 'Welch', 'ANOVA', 'WelchANOVA', 'MannWhitney', 'Kruskal'],
    'demographicDifferences',
  ],
  // Prespecified weights, scores and control groups vary by design. Test contrasts against fixed references.
  ONE_WAY_ANOVA: ['ANOVA', 'oneWayAnova', 'oneWayContrasts'],
  WELCH_ANOVA: ['WelchANOVA', 'welchAnova'],
  TWO_WAY_ANOVA: ['TwoWay', 'twoWayAnova'],
  FACTORIAL_ANOVA: ['Factorial', 'factorialAnova'],
  PEER_ANOVA: ['Repeated', 'repeatedMeasuresAnova'],
  FACTORIAL_REPEATED_ANOVA: ['FactorialRM', 'factorialRepeatedMeasuresAnova'],
  MIXED_ANOVA: ['MixedANOVA', 'mixedAnova'],
  ANCOVA: ['ANCOVA', 'ancova'],
  MANOVA: ['MANOVA', 'manova'],
  MEDIAN_TEST: ['Mood', 'medianTest'],
  TWO_SAMPLE_KS: ['KS2', 'twoSampleKS'],
  MANN_WHITNEY: ['MannWhitney', 'mannWhitney'],
  SIGN_TEST: ['Sign', 'signTest'],
  WILCOXON: ['Wilcoxon', 'wilcoxon'],
  KRUSKAL_WALLIS: ['Kruskal', 'kruskalWallis'],
  FRIEDMAN: ['Friedman', 'friedman'],
  // Deletion patterns and within-sample comparisons use constructed samples
  // with known overlap and missingness. Public timings cover complete cases.
  CORRELATION_TABLE: [['Describe', 'Pearson', 'Spearman', 'Alpha'], 'correlationTable'],
  PEARSON_CORRELATION_TEST: [
    'Pearson',
    'pearson',
    'correlationPairs',
    'correlationPermutationTest',
  ],
  POINT_BISERIAL: ['PointBiserial', 'pointBiserial'],
  PHI: ['Phi', 'phiCorrelation'],
  SPEARMAN: ['Spearman', 'spearman', 'correlationPairs'],
  KENDALL: ['Kendall', 'kendall', 'correlationPairs'],
  PARTIAL_CORRELATION: ['Partial', 'partialCorrelation', 'correlationPairs'],
  CORRELATION_DIFFERENCE: ['CompareR', 'compareCorrelations', 'compareDependentCorrelations'],
  ONE_LINEAR_REGRESSION: ['SimpleOLS', 'linearRegression'],
  MULTI_LINEAR_REGRESSION: [['OLS', 'Stepwise'], 'linearRegression', 'stepwiseRegression'],
  BLOCK_REGRESSION: ['Blocks', 'hierarchicalRegression'],
  LOGISTIC: ['Logistic', 'logisticRegression'],
  ROC: ['ROC', 'roc'],
  MULTILEVEL_MODEL: ['HLM', 'linearMixedModel'],
  LINEAR_MIXED_MODEL: ['LMM', 'linearMixedModel'],
  SIMPLE_MEDIATOR_TEST: ['Mediation', 'mediation'],
  MULTIPLE_MEDIATION: ['Parallel', 'multipleMediation'],
  MODERATION: ['Moderation', 'moderation'],
  MODERATED_MEDIATION: ['Conditional', 'moderatedMediation'],
  ITEM_ANALYSIS: ['Items', 'itemAnalysis'],
  HOMO_RELIABILITY: ['Alpha', 'cronbachAlpha', 'omegaTotal'],
  HALF_RELIABILITY: ['Split', 'splitHalf'],
  CORR_RELIABILITY: ['Retest', 'testRetest'],
  KENDALL_W: ['KendallW', 'kendallW'],
  ICC: ['ICC', 'icc'],
  KAPPA: ['Kappa', 'kappa'],
  // The EFA benchmark has one factor. Tucker matching and stability require paired
  // loading matrices, so rotationReference.mjs uses fixed resamples instead.
  EFA: ['EFA', 'efa', 'tuckerCongruence'],
  // Known anchor changes and specified indirect contrasts need controlled samples.
  CFA: [['CFA', 'CFAml', 'FIML', 'WLSMV'], 'cfa'],
  STRUCTURAL_EQUATION_MODEL: [['SEM', 'SEMGroups', 'SEMSerial', 'SEMABC', 'WLSMV'], 'sem'],
  // The public cases exercise the shared estimators. Known loading partitions,
  // rotation optima and fixed draws for the additional models use constructed references.
  ADVANCED_SEM: [
    ['CFAml', 'CFA', 'SEMABC', 'SEMACB', 'WLSMV'],
    'fitSem',
    'compareSem',
    'measurementModel',
    'fitMeasurement',
    'fitEsem',
    // Repeated indicators, two-level anchors, DIF and matched products need
    // constructed observations with known effects. See tests/precision in the library.
    'longitudinalInvariance',
    'secondOrderInvariance',
    'fitMimic',
    'fitLatentInteraction',
  ],
  LATENT_PROFILE: ['LPA', 'latentProfiles'],
}
