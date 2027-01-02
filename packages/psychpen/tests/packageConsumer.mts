// Compiled in an isolated installation with no Node, DOM or app types.
import {
  principalComponents,
  canonicalCorrelation,
  kMeans,
  hierarchicalClustering,
  discriminantAnalysis,
  samplingSimulation,
  type SamplingOptions,
  type SamplingResult,
  type NormalSummary,
  normalSimulation,
  distributionProbability,
  type ProbabilityQuery,
  type TTestDesign,
  tTestPower,
  tTestObservation,
  correlationTable,
  demographicDifferences,
  dummyCode,
  missingData,
  outliers,
  scaleScorer,
  aggregateTrials,
  type TrialResult,
  screenResponses,
  bootstrap,
  mean,
  type BootstrapResult,
  independentPermutationTest,
  pairedPermutationTest,
  type PermutationOptions,
  type PermutationResult,
  signalDetection,
  type SignalDetectionResult,
  twoProportionTest,
  kendall,
  extendedDescriptives,
  oneSampleZTest,
  independentZTest,
  varianceTest,
  varianceRatioTest,
  medianTest,
  cochranQ,
  twoSampleKS,
  pointBiserial,
  phiCorrelation,
  kendallW,
  signTest,
  binomialTest,
  factorialAnova,
  type RepeatedDesign,
  linearRegression,
  pearson,
  spearman,
  power,
  summaryAnalysis,
  compareDependentCorrelations,
  type CFAOptions,
  fitSem,
  longitudinalInvariance,
  fitMimic,
  type LatentInteractionOptions,
  type SecondOrderOptions,
  fitEsem,
  fitMeasurement,
  tuckerCongruence,
  type EsemFit,
  type MeasurementFit,
  type SemModel,
  type SemFit,
} from 'psychpen'
import {
  factorialRepeatedMeasuresAnova,
  oneWayContrasts,
  type FactorialOptions,
} from 'psychpen/anova'
import { correlationPairs } from 'psychpen/correlation'
import {
  type BootstrapOptions,
  boxSummary,
  densityCurve,
  histogram,
  kmeans1d,
  likertSummary,
  meanError,
  meanSummary,
  quantilePairs,
} from 'psychpen/descriptive'
import { distributionDensity, type ProbabilityDistribution } from 'psychpen/distributions'
import { effectSize, type EffectSizeOptions } from 'psychpen/effects'
import { efa, type EFAOptions } from 'psychpen/factors'
import { tDensity, drawT } from 'psychpen/power'
import { fitTrend, LinearRegressionOne } from 'psychpen/regression'
import { measurementModel, type MeasurementOptions } from 'psychpen/sem'
import {
  cfa,
  sem,
  compareSem,
  fitLatentInteraction,
  secondOrderInvariance,
  type LongitudinalOptions,
  type MimicOptions,
  type SemComparison,
} from 'psychpen/sem'
import {
  randomizeRows,
  type RandomAllocation,
  type RandomPlan,
  readCsv,
  readSheet,
  writeCsv,
  writeSheet,
  type Sheet,
} from 'psychpen/sheet'
import { correlationPermutationTest, permutationDefaults } from 'psychpen/tests'
import { openZip, createZip } from 'psychpen/zip'

const distribution: ProbabilityDistribution = { kind: 'binomial', trials: 2, prob: 0.5 }
const query: ProbabilityQuery = { region: 'inside', lower: 1, upper: 1 }
const sampling: SamplingOptions = {
  population: { kind: 'normal', mean: 0, std: 1 },
  n: 4,
  seed: 42,
  confidence: 0.95,
}
const simulatedSample: SamplingResult = samplingSimulation(sampling)(10)
const normal: NormalSummary = normalSimulation({ mean: 0, std: 1, df: 3 })(10)
const tDesign: TTestDesign = { kind: 'one', number: 4, effect: 0, alpha: 0.05, alternative: 'two' }
const plan: RandomPlan = { kind: 'equal', groups: 2 }
const allocated: RandomAllocation = randomizeRows([1, 1, 2, 2], plan, 42)
export const teaching = [
  distributionProbability(distribution, query).probability,
  distributionDensity(distribution, 1),
  simulatedSample.theoreticalSE,
  simulatedSample.intervals.length,
  normal.count,
  tTestPower(tDesign).power,
  tTestObservation(tDesign, 0).p,
  tDensity(0, 1),
  drawT(3, 0, () => 0.5),
  ...allocated.totals,
]
const bootstrapOptions: BootstrapOptions = { samples: 200, seed: 3, confidence: 0.9, method: 'bca' }
export const interval: BootstrapResult = bootstrap(
  [1, 2, 4, 8, 16, 32, 64, 128],
  mean,
  bootstrapOptions,
)

export const detection: SignalDetectionResult = signalDetection({
  hits: 7,
  misses: 3,
  falseAlarms: 0,
  correctRejections: 10,
})
export const foundations = [
  pointBiserial([1, 2, 3], [0, 1, 1]).n,
  phiCorrelation([0, 1], [1, 0]).phi,
  kendallW([
    [1, 2, 3],
    [3, 2, 1],
  ]).w,
  twoProportionTest([5, 2], [10, 10]).difference,
  kendall([1, 2, 3], [3, 2, 1]).tau,
  oneSampleZTest([1, 3], 1).estimate,
  independentZTest([2], [1], 1, 1).estimate,
  varianceTest([1, 3], 1).df,
  varianceRatioTest([1, 3], [1, 2]).ratio,
  medianTest([
    [1, 2],
    [3, 4],
  ]).median,
  cochranQ([
    [1, 0],
    [0, 1],
    [1, 0],
  ]).df,
  twoSampleKS([1, 2], [3, 4]).statistic,
  extendedDescriptives([1, 2, 3]).iqr,
]
const exact: PermutationOptions = { method: 'exact', seed: permutationDefaults.seed }
const independent: PermutationResult = independentPermutationTest([8, 6, 8], [0, 5, 4, 8, 0], exact)
export const exactTests = [
  binomialTest(0, 4).p,
  signTest([3, 4, 5, 6], 2).test?.p,
  independent.p,
  pairedPermutationTest([3, 4, 5, 6], [2, 2, 2, 2], exact).p,
  correlationPermutationTest([1, 2, 3, 5], [0, 5, 6, 8], exact).p,
]

const pairedEffect: EffectSizeOptions = { kind: 'paired', difference: 2, sd: 4, n: 25 }
const sample = [
  [1, 3, 2, 4, 5],
  [2, 4, 5, 1, 3],
  [4, 3, 2, 1, 5],
]
const groups = [3, 6, 7].map((value) => ({ n: 10, mean: value, sd: 2 }))
export const comparisons = [
  summaryAnalysis({ method: 'pairedT', n: 25, meanDiff: 2, sdDiff: 4 }).t,
  effectSize(pairedEffect).find((e) => e.measure === 'dz')?.value,
  oneWayContrasts(groups, { type: 'dunnett', control: 0 }).rows[0].estimate,
  compareDependentCorrelations(sample).method,
  ...Array.from(
    correlationPairs([...sample, [1, null, 3, 2, 4]], { missing: 'pairwise' }),
    (pair) => pair.n,
  ).toSorted((a, b) => a - b),
]

export async function factorialModels() {
  const options: FactorialOptions = { marginal: ['a'] }
  const between = { a: [1, 1, 1, 1, 2, 2, 2, 2], b: [1, 1, 2, 2, 1, 1, 2, 2] }
  const fit = await factorialAnova([2, 4, 4, 7, 3, 4, 6, 8], between, options)
  const design: RepeatedDesign = {
    within: ['a', 'b'].map((name) => ({ name, levels: [1, 2] })),
    samples: [
      [2, 4, 5],
      [4, 7, 1],
      [3, 4, 6],
      [6, 8, 3],
    ],
  }
  const repeated = await factorialRepeatedMeasuresAnova(design, options)
  return [fit, repeated].map((model) => model.main.map((effect) => effect.df2))
}

export function regression(x: number[], y: number[]) {
  const { r } = pearson(x, y)
  const { rho } = spearman(x, y)
  const { coefficients, r2 } = linearRegression(x, y)
  return { r, rho, coefficients, r2, clusters: kmeans1d(x, 2) } satisfies {
    clusters: number[]
    r: number
    rho: number
    coefficients: number[]
    r2: number
  }
}

interface RecordRow {
  M1: number
  M2: number
  M3: number | null
  E1: number
  E2: number
  E3: number
}

export function latent(data: readonly RecordRow[]) {
  const options: CFAOptions = {
    factors: { motivation: ['M1', 'M2', 'M3'], engagement: ['E1', 'E2', 'E3'] },
    estimator: 'MLR',
  }
  const { fit, loadings } = cfa(data, options)
  const { paths } = sem(data, { ...options, equations: { engagement: ['motivation'] } })
  const values: number[] = [fit.cfi, fit.rmsea, loadings[1].estimate, paths[0].standardized]
  return values
}

export const sampleSize: number = (
  await power({ kind: 'correlation', mode: 'size', effect: 0.3, target: 0.8, alpha: 0.05 })
).n
// @ts-expect-error The public declarations must reject nonnumeric columns.
export const invalid = () => spearman(['1'], [2])

export function figureStatistics(x: number[], y: number[]) {
  const { n, sd } = meanSummary(x)
  const trend = fitTrend(x, y)
  return {
    n,
    se: meanError(n, sd, 'se'),
    median: boxSummary(x).box[2],
    counts: histogram(x, { bins: 2 }).map((bin) => bin.count),
    bandwidth: densityCurve(x, 1).bandwidth,
    quantiles: quantilePairs(null, x, 5, true).points.length,
    midpoint: likertSummary(x)[2].proportion,
    fitted: trend.predict(3),
    interval: trend.interval(3),
    slope: new LinearRegressionOne(x, y).slopeInterval(),
  }
}

const moments = {
  variables: ['x', 'y'],
  n: 100,
  divisor: 'n',
  covariance: [
    [4, 2],
    [2, 2],
  ],
} as const
const custom: SemModel = {
  estimator: 'ML',
  terms: [{ lhs: 'y', op: '~', rhs: 'x', label: 'a' }],
  defined: { twice: '2*a' },
}
export const customFit: SemFit = fitSem(moments, custom)
export const competing: SemComparison = compareSem(moments, [
  custom,
  { estimator: 'ML', terms: [{ lhs: 'y', op: '~', rhs: 'x', fixed: 0 }] },
])

const signs = (i: number, j: number): number =>
  i ? (i & j & 1 ? -1 : 1) * signs(i >> 1, j >> 1) : 1
const variables = 'abcdefghi'.split('')
const columns = variables.map((_, j) =>
  Array.from(
    { length: 64 },
    (_row, i) => signs(i, 1) + signs(i, 2 + Math.floor(j / 3)) + 2 * signs(i, 5 + j),
  ),
)
const extraction: EFAOptions = {
  factors: 2,
  iterations: 10,
  retention: ['map'],
  scores: 'regression',
}
const exploration = efa(columns.slice(0, 6), extraction)
const aligned = tuckerCongruence(exploration.loadings, exploration.loadings)
const measurement: MeasurementOptions = {
  kind: 'secondOrder',
  estimator: 'ML',
  factors: { A: variables.slice(0, 3), B: variables.slice(3, 6), C: variables.slice(6) },
}
const rows = columns[0].map((_, i) =>
  Object.fromEntries(variables.map((v, j) => [v, columns[j][i]])),
)
const calculated: MeasurementFit = fitMeasurement(rows, measurement)
const fitted = fitSem(rows, measurementModel(measurement))
const pattern = [
  [8, 5, 0],
  [5, 6, 0],
  [6, 4, 0],
  [4, 7, 0],
  [6, 0, 4],
  [5, 0, 5],
  [7, 0, 3],
  [3, 0, 4],
  [4, -3, 5],
]
const joint: EsemFit = fitEsem(
  {
    variables,
    n: 512,
    divisor: 'n',
    covariance: pattern.map((a, i) =>
      pattern.map((b, j) => a.reduce((s, v, k) => s + (v * b[k]) / 64, Number(i === j))),
    ),
  },
  {
    items: variables.slice(0, 8),
    outcome: 'i',
    factors: 3,
    estimator: 'ML',
    rotation: 'biquartimin',
  },
)
export const scale = [
  exploration.retention?.map?.values.length,
  exploration.scores?.values.length,
  fitted.fit.df,
  joint.fit.df,
  aligned.coefficients[0],
  calculated.validity?.total.cr,
]

const schools = ['north', 'south'].flatMap((site, k) =>
  rows.map((row) => ({
    ...Object.fromEntries(variables.map((name) => [name, row[name] + k / 2])),
    site,
  })),
)
const hierarchy: SecondOrderOptions = {
  factors: measurement.factors,
  group: 'site',
  estimator: 'ML',
}
const waves: LongitudinalOptions = {
  waves: { pre: { F: variables.slice(0, 3) }, post: { F: variables.slice(3, 6) } },
  estimator: 'ML',
}
const direct: MimicOptions = {
  factors: { F: variables.slice(0, 3) },
  causes: ['d'],
  dif: [{ item: 'c', cause: 'd' }],
  estimator: 'ML',
}
const products: LatentInteractionOptions = {
  factors: { X: ['a', 'b', 'c'], W: ['d', 'e', 'f'] },
  predictor: 'X',
  moderator: 'W',
  outcome: 'y',
  estimator: 'ML',
}
const paired = rows.map((_, i) => {
  const x = signs(i, 1),
    w = signs(i, 2)
  return {
    a: x + signs(i, 4),
    b: x + signs(i, 8),
    c: x + signs(i, 12),
    d: w + signs(i, 16),
    e: w + signs(i, 32),
    f: w + signs(i, 48),
    y: x + w + (x * w) / 2 + signs(i, 7),
  }
})
const nonlinear = fitSem(rows, {
  estimator: 'ML',
  terms: [
    { lhs: 'b', op: '~', rhs: 'a', label: 'first' },
    { lhs: 'c', op: '~', rhs: 'b', label: 'second' },
    { lhs: 'c', op: '~', rhs: 'a', label: 'direct' },
  ],
  constraints: { direct: 'first * second' },
  defined: { gap: 'direct - first * second' },
})
const paths = sem(schools, {
  group: 'site',
  equations: { b: ['a'], c: ['b', 'a'] },
  estimator: 'ML',
  equalPaths: [[['a', 'b']]],
  indirectContrasts: [
    { first: ['a', 'b', 'c'], second: ['a', 'b', 'c'], firstGroup: 'north', secondGroup: 'south' },
  ],
})
export const extended = [
  cfa(schools, {
    ...hierarchy,
    referenceGroup: 'south',
    release: [{ item: 'b', group: 'north', parameter: 'intercept' }],
  }).pairwiseMeans[0].estimate,
  secondOrderInvariance(schools, hierarchy).pairwiseMeans[0].estimate,
  longitudinalInvariance(rows, waves).n,
  fitMimic(rows, direct).n,
  fitLatentInteraction(paired, products).interaction.estimate,
  nonlinear.defined[0].estimate,
  paths.likelihoodRatio.df,
  paths.contrasts[0].estimate,
  Number(paths.paths[0].standardizedSE > 0),
]

export async function spreadsheets() {
  const records = [{ id: '001', score: -2.5 }]
  const csv = writeCsv(records)
  const zip = openZip(await createZip({ 'table.csv': csv }))
  const text: Sheet = await readCsv(await zip.read('table.csv'))
  const book = await readSheet(await writeSheet(records, 'xlsx'), 'xlsx')
  const survey = await readCsv(writeCsv(rows))
  const model = cfa(survey.rows, { factors: measurement.factors, estimator: 'ML' })
  return [text.rows, book.rows, model.fit.converged]
}

const score = scaleScorer([
  {
    name: 'total',
    items: ['a', 'b'],
    reverse: ['b'],
    lower: 1,
    upper: 5,
    aggregate: 'sum',
    minimum: 2,
    dimensions: [{ name: 'part', items: ['b'], aggregate: 'mean', minimum: 1 }],
  },
])({ a: 3, b: 2 })[0]
const trials: TrialResult = aggregateTrials({
  subject: [1, 1, 1],
  rt: [310, 330, 400],
  outcome: ['correct', 'error', 'correct'],
})
export const questionnaire = [
  trials.wide[0].cells[0]?.mean,
  score.score,
  score.dimensions[0].score,
  screenResponses([
    [1, 2],
    [1, 3],
  ]).flagged,
  missingData(
    [
      [1, 2],
      [2, null],
    ],
    { mcar: false },
  ).missing,
  outliers([[1, 2, 3, 4, 30]]).flagged,
  dummyCode(['a', 'b', 'c', null], 'b').columns.get('a'),
  correlationTable([
    [1, 2, 4],
    [5, 4, 3],
  ]).pairs[0].n,
  demographicDifferences([['a', 'a', 'b', 'b']], [[2, 4, 6, 9]])[0].test?.kind,
]

const indicators = [
  [0, 1, 2, 1, 2, 0, 9, 10, 11, 10, 11, 9],
  [1, 0, 1, 2, 2, 0, 10, 9, 10, 11, 11, 9],
]
const classes = indicators[0].map((v) => (v < 5 ? 'a' : 'b'))
export const multivariate = [
  principalComponents(indicators).rank,
  canonicalCorrelation([indicators[0]], [indicators[1]]).correlations.length,
  kMeans(indicators, { clusters: 2 }).counts,
  hierarchicalClustering(indicators, { clusters: 2 }).counts,
  discriminantAnalysis(indicators, classes, { folds: 3 }).validation.accuracy,
  discriminantAnalysis(indicators, classes, { method: 'qda', folds: 3 }).validation.accuracy,
]
