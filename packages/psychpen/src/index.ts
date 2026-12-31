/**
 * Common statistical functions and types. Import model classes and lower-level routines from their respective submodules.
 *
 * 常用统计函数与类型。模型类和底层计算函数可从对应的子模块导入。
 *
 * @module psychpen
 */

export {
  oneWayAnova,
  welchAnova,
  repeatedMeasuresAnova,
  twoWayAnova,
  factorialAnova,
  factorialRepeatedMeasuresAnova,
  type AnovaFactor,
  type FactorialOptions,
  type RepeatedDesign,
  mixedAnova,
  ancova,
  manova,
} from './anova.ts'
export {
  twoProportionTest,
  type TwoProportionOptions,
  type TwoProportionResult,
  binomialTest,
  type BinomialTestResult,
  frequencies,
  goodnessOfFit,
  chiSquare,
  mcnemar,
} from './categorical.ts'
export {
  pointBiserial,
  phiCorrelation,
  kendallW,
  type PointBiserialResult,
  type PhiCorrelationResult,
  type KendallWResult,
  kendall,
  type KendallResult,
  pearson,
  spearman,
  partialCorrelation,
  compareCorrelations,
} from './correlation.ts'
export {
  bootstrap,
  type BootstrapOptions,
  type BootstrapResult,
  extendedDescriptives,
  type ExtendedDescriptiveOptions,
  describe,
  kmeans1d,
  meanSummary,
  meanError,
  type ErrorSize,
  boxSummary,
  histogram,
  quantilePairs,
  densityCurve,
  likertSummary,
  sum,
  mean,
  median,
  mode,
  min,
  max,
  quantile,
  range,
  std,
  vari,
  cov,
  skewness,
  kurtosis,
  centralize,
  standardize,
  type Observation,
} from './descriptive.ts'
export {
  adjustPValues,
  c2p,
  f2p,
  t2p,
  z2p,
  p2c,
  p2f,
  p2t,
  p2z,
  studentizedRange,
  type Correction,
} from './distributions.ts'
export { efa, omegaTotal, tuckerCongruence, type EFAOptions } from './factors.ts'
export { logisticRegression, roc, type LogisticOptions } from './logistic.ts'
export {
  mediation,
  multipleMediation,
  moderatedMediation,
  type MultipleMediationOptions,
  type ModeratedMediationOptions,
} from './mediation.ts'
export { linearMixedModel, type MixedOptions } from './mixed.ts'
export { power, type PowerOptions } from './power.ts'
export { latentProfiles, type ProfileOptions } from './profiles.ts'
export {
  medianTest,
  cochranQ,
  twoSampleKS,
  type MedianTestResult,
  type CochranQResult,
  type TwoSampleKSResult,
  signTest,
  type SignTestResult,
  mannWhitney,
  wilcoxon,
  kruskalWallis,
  friedman,
  ranks,
  fisherExact,
} from './ranks.ts'
export {
  linearRegression,
  fitTrend,
  type Trend,
  hierarchicalRegression,
  stepwiseRegression,
  moderation,
} from './regression.ts'
export { cronbachAlpha, kappa, itemAnalysis, splitHalf, testRetest, icc } from './reliability.ts'
export {
  cfa,
  sem,
  fitSem,
  compareSem,
  measurementModel,
  fitMeasurement,
  type MeasurementOptions,
  type MeasurementFit,
  type MeasurementValidity,
  fitEsem,
  type EsemOptions,
  type EsemFit,
  type SemDiagnostics,
  type SemModel,
  type SemTerm,
  type SemMoments,
  type SemFit,
  type SemComparison,
  type CFAOptions,
  type CfaRelease,
  fitLatentInteraction,
  type LatentInteractionOptions,
  type LatentInteractionFit,
  type SEMOptions,
  type Estimator,
  type Factors,
} from './sem.ts'
export {
  oneSampleZTest,
  independentZTest,
  varianceTest,
  varianceRatioTest,
  type ZTestOptions,
  type VarianceTestOptions,
  type VarianceRatioTestOptions,
  oneSampleTTest,
  independentTTest,
  pairedTTest,
  welchTTest,
  levene,
  shapiroWilk,
  kolmogorovSmirnov,
  skewnessTest,
  kurtosisTest,
  type TTestOptions,
  type Alternative,
} from './tests.ts'
export type { Group } from './validation.ts'
export { setMessageLanguage, type Language } from './locale.ts'
