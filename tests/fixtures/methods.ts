import { STATISTICS_SUB_PAGES_LABELS as labels } from '../../src/lib/catalog'

const waves = ['grade8', 'grade9', 'grade10', 'grade11']
const pair = { variables: ['grade8', 'grade9'] }
const groups = { value: 'Memory', group: 'Dx' }
const tTest = { alpha: 0.05, alternative: 'two.sided', expect: 0 }
const between = { ...tTest, dataVar: 'Memory', groupVar: 'Sex' }
const anxiety = ['anxious', 'jittery', 'nervous']
const calm = ['calm', 'relaxed', 'at.ease']
const path = { x: 'Speed', m: 'Attention', y: 'Visual' }
const bootstrap = { B: 1000, seed: 2026 }
const indicators = ['Speed', 'Attention', 'Memory']

export const multivariateVariants = [
  {
    label: labels.CLUSTERING,
    key: 'hierarchical',
    params: {
      variables: indicators,
      method: 'hierarchical',
      metric: 'manhattan',
      linkage: 'average',
      clusters: 3,
    },
  },
  {
    label: labels.DISCRIMINANT,
    key: 'qda',
    params: {
      variables: indicators,
      group: 'Dx',
      method: 'qda',
      prior: 'equal',
      folds: 4,
      seed: 0,
    },
  },
] as const

export const permutationCases = {
  TWO_SAMPLE_T_TEST: { ...tTest, dataVar: 'x', groupVar: 'g', permutation: 'exact' },
  PEER_SAMPLE_T_TEST: { ...tTest, variable1: 'x', variable2: 'y', permutation: 'auto', seed: 0 },
  PEARSON_CORRELATION_TEST: {
    variables: ['x', 'y', 'z'],
    alpha: 0.05,
    permutation: 'random',
    permutations: 999,
    seed: 73,
    correction: 'holm',
    missing: 'pairwise',
  },
} as const

export const calculationCases = {
  SUMMARY: { method: 'pairedT', n: 25, meanDiff: 2, sdDiff: 4 },
  EFFECTS: { kind: 'paired', n: 25, difference: 2, sd: 4 },
} as const

const factors = { A: ['x1', 'x2', 'x3'], B: ['x4', 'x5', 'x6'], C: ['x7', 'x8', 'x9'] }
export const measurementCases = {
  sample: 'HS1939',
  cfa: { kind: 'cfa', estimator: 'ML', factors, bootstrap: 100, seed: 2026 },
  secondOrder: { kind: 'secondOrder', factors, general: 'Higher' },
  esem: {
    estimator: 'ML',
    items: Object.values(factors).flat().slice(0, 8),
    outcome: 'x9',
    factors: 3,
  },
} as const

export const methodCases = {
  [labels.DESCRIPTION]: {
    sample: 'NeuroCog',
    parameters: {
      variables: ['Attention', 'Verbal', 'Visual'],
      statistic: [
        'count',
        'mean',
        'se',
        'ci',
        'iqr',
        'cv',
        'mad',
        'skewness',
        'excess',
        'percentiles',
        'percentileRanks',
      ],
      alpha: 0.05,
      percentiles: [10, 90],
      scores: [8, 12],
    },
  },
  [labels.FREQUENCY]: {
    sample: 'NeuroCog',
    parameters: { variable: 'Dx', kind: 'uniform' },
  },
  [labels.OUTLIERS]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Attention', 'Verbal', 'Visual'] },
  },
  [labels.MISSING_DATA]: {
    sample: 'bfi',
    parameters: { variables: ['A1', 'A2', 'A3', 'A4', 'A5'], mcar: true },
  },
  [labels.BINOMIAL]: {
    sample: 'NeuroCog',
    parameters: { variable: 'Sex', event: 'Male', proportion: 0.6 },
  },
  [labels.TWO_PROPORTIONS]: {
    sample: 'ADHD_df',
    parameters: { variable: 'distract', event: '1', group: 'group' },
  },
  [labels.SIGNAL_DETECTION]: {
    sample: 'ADHD_df',
    parameters: {
      stimulus: 'distract',
      signal: '1',
      response: 'forget',
      yes: '1',
      groups: ['group'],
    },
  },
  [labels.CROSS_TAB]: {
    sample: 'NeuroCog',
    parameters: { row: 'Sex', column: 'Dx' },
  },
  [labels.COCHRAN_Q]: {
    sample: 'ADHD_df',
    parameters: { variables: ['avoid', 'closeatt', 'distract'], event: '1' },
  },
  [labels.MCNEMAR]: {
    sample: 'ADHD_df',
    parameters: { variables: ['distract', 'forget'] },
  },
  [labels.ONE_SAMPLE_Z]: {
    sample: 'NeuroCog',
    parameters: { ...tTest, variable: 'Speed', sigma: 10, expect: 20 },
  },
  [labels.INDEPENDENT_Z]: {
    sample: 'NeuroCog',
    parameters: { ...tTest, value: 'Speed', group: 'Sex', sigma1: 10, sigma2: 12 },
  },
  [labels.VARIANCE_TEST]: {
    sample: 'NeuroCog',
    parameters: { ...tTest, variable: 'Speed', expect: 100 },
  },
  [labels.VARIANCE_RATIO]: {
    sample: 'NeuroCog',
    parameters: { ...tTest, value: 'Speed', group: 'Sex', expect: 1 },
  },
  [labels.ONE_SAMPLE_T_TEST]: {
    sample: 'NeuroCog',
    parameters: { ...tTest, variable: 'Age', expect: 40 },
  },
  [labels.TWO_SAMPLE_T_TEST]: {
    sample: 'NeuroCog',
    parameters: between,
  },
  [labels.PEER_SAMPLE_T_TEST]: {
    sample: 'VocabGrowth',
    parameters: { ...tTest, variable1: 'grade9', variable2: 'grade8' },
  },
  [labels.WELCH_T_TEST]: {
    sample: 'NeuroCog',
    parameters: between,
  },
  [labels.DEMOGRAPHICS]: {
    sample: 'NeuroCog',
    parameters: {
      groups: ['Sex', 'Dx'],
      outcomes: ['Memory', 'Attention'],
      method: 'welch',
      postHoc: true,
      correction: 'holm',
    },
  },
  [labels.ONE_WAY_ANOVA]: {
    sample: 'NeuroCog',
    parameters: { ...groups, method: ['Tukey'], contrast: 'dunnett', control: 'Control' },
  },
  [labels.WELCH_ANOVA]: {
    sample: 'NeuroCog',
    parameters: groups,
  },
  [labels.PEER_ANOVA]: {
    sample: 'VocabGrowth',
    parameters: { value: waves },
  },
  [labels.TWO_WAY_ANOVA]: {
    sample: 'NeuroCog',
    parameters: { value: 'Memory', factorA: 'Dx', factorB: 'Sex' },
  },
  [labels.FACTORIAL_ANOVA]: {
    sample: 'HS1939',
    parameters: {
      value: 'x1',
      between: ['school', 'sex', 'grade'],
      test: ['sex'],
      by: ['school'],
      facet: 'grade',
    },
  },
  [labels.FACTORIAL_REPEATED_ANOVA]: {
    sample: 'small.msq',
    parameters: {
      between: ['gender'],
      within: [
        { name: 'Scale', levels: ['A', 'B'] },
        { name: 'Item', levels: ['1', '2', '3'] },
      ],
      variables: [...anxiety, ...calm],
      test: ['Item'],
      by: ['Scale'],
      facet: 'Item',
    },
  },
  [labels.MIXED_ANOVA]: {
    sample: 'anorexia',
    parameters: { variables: ['Prewt', 'Postwt'], group: 'Treat' },
  },
  [labels.ANCOVA]: {
    sample: 'NeuroCog',
    parameters: { value: 'Memory', group: 'Sex', controls: ['Age'] },
  },
  [labels.MANOVA]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Memory', 'Visual'], group: 'Sex' },
  },
  [labels.MEDIAN_TEST]: { sample: 'NeuroCog', parameters: { ...groups, ties: 'below' } },
  [labels.TWO_SAMPLE_KS]: {
    sample: 'NeuroCog',
    parameters: { value: 'Speed', group: 'Sex', alternative: 'two.sided' },
  },
  [labels.MANN_WHITNEY]: {
    sample: 'NeuroCog',
    parameters: { value: 'Memory', group: 'Sex' },
  },
  [labels.SIGN_TEST]: {
    sample: 'VocabGrowth',
    parameters: { variables: ['grade9', 'grade8'] },
  },
  [labels.WILCOXON]: {
    sample: 'VocabGrowth',
    parameters: pair,
  },
  [labels.KRUSKAL_WALLIS]: {
    sample: 'NeuroCog',
    parameters: groups,
  },
  [labels.FRIEDMAN]: {
    sample: 'VocabGrowth',
    parameters: { variables: waves },
  },
  [labels.SHAPIRO]: {
    sample: 'VocabGrowth',
    parameters: pair,
  },
  [labels.KOLMOGOROV_SMIRNOV_TEST]: {
    sample: 'VocabGrowth',
    parameters: pair,
  },
  [labels.KURTOSIS_SKEWNESS]: {
    sample: 'VocabGrowth',
    parameters: pair,
  },
  [labels.LEVENE_TEST]: {
    sample: 'NeuroCog',
    parameters: { dataVar: 'Memory', groupVar: 'Sex', center: 'median' },
  },
  [labels.CORRELATION_TABLE]: {
    sample: 'NeuroCog',
    parameters: {
      variables: ['Attention', 'Verbal', 'Visual'],
      method: 'spearman',
      missing: 'pairwise',
      diagonal: 'blank',
    },
  },
  [labels.PEARSON_CORRELATION_TEST]: {
    sample: 'NeuroCog',
    parameters: {
      variables: ['Attention', 'Verbal', 'Visual'],
      alpha: 0.05,
      correction: 'holm',
      missing: 'pairwise',
    },
  },
  [labels.POINT_BISERIAL]: {
    sample: 'NeuroCog',
    parameters: { value: 'Speed', group: 'Sex', alpha: 0.05 },
  },
  [labels.PHI]: { sample: 'ADHD_df', parameters: { row: 'distract', column: 'forget' } },
  [labels.SPEARMAN]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Attention', 'Verbal', 'Visual'], correction: 'holm' },
  },
  [labels.KENDALL]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Speed', 'Attention', 'Memory'], correction: 'holm' },
  },
  [labels.PARTIAL_CORRELATION]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Attention', 'Verbal', 'Visual'], controls: ['Age'] },
  },
  [labels.CORRELATION_DIFFERENCE]: {
    sample: 'NeuroCog',
    parameters: { design: 'shared', x: 'Attention', y: 'Visual', z: 'Memory' },
  },
  [labels.LOGISTIC]: {
    sample: 'NeuroCog',
    parameters: { y: 'Sex', x: ['Age', 'Attention'], event: 'Male' },
  },
  [labels.ROC]: {
    sample: 'NeuroCog',
    parameters: { y: 'Sex', score: 'Speed', event: 'Male' },
  },
  [labels.ONE_LINEAR_REGRESSION]: {
    sample: 'NeuroCog',
    parameters: { independent_var: 'Age', dependent_var: 'Memory' },
  },
  [labels.MULTI_LINEAR_REGRESSION]: {
    sample: 'NeuroCog',
    parameters: { x: ['Age', 'Attention', 'Verbal'], y: 'Memory', method: 'standard' },
  },
  [labels.BLOCK_REGRESSION]: {
    sample: 'NeuroCog',
    parameters: { blocks: [['Age'], ['Attention', 'Verbal']], y: 'Memory' },
  },
  [labels.SIMPLE_MEDIATOR_TEST]: {
    sample: 'NeuroCog',
    parameters: { ...path, ...bootstrap },
  },
  [labels.MULTIPLE_MEDIATION]: {
    sample: 'NeuroCog',
    parameters: {
      x: 'Speed',
      mediators: ['Attention', 'Verbal'],
      model: 'parallel',
      y: 'Visual',
      ...bootstrap,
    },
  },
  [labels.MODERATION]: {
    sample: 'NeuroCog',
    parameters: { x: 'Attention', w: 'Speed', y: 'Visual', kind: 'continuous' },
  },
  [labels.MODERATED_MEDIATION]: {
    sample: 'NeuroCog',
    parameters: { ...path, w: 'Verbal', stage: 'first', ...bootstrap },
  },
  [labels.MULTILEVEL_MODEL]: {
    sample: 'MathAchieve',
    parameters: { cluster: 'School', within: ['SES'], y: 'MathAch' },
  },
  [labels.LINEAR_MIXED_MODEL]: {
    sample: 'sleepstudy',
    parameters: { subject: 'Subject', time: 'Days', y: 'Reaction', random: 'slope' },
  },
  [labels.KENDALL_W]: {
    sample: 'sleep_disorder_df',
    parameters: { variables: ['manual', 'automated', 'partial'] },
  },
  [labels.ICC]: {
    sample: 'sleep_disorder_df',
    parameters: { variables: ['manual', 'automated'] },
  },
  [labels.KAPPA]: {
    sample: 'ADHD_df',
    parameters: { variables: ['distract', 'forget'] },
  },
  [labels.ITEM_ANALYSIS]: {
    sample: 'small.msq',
    parameters: { variables: anxiety, lower: 0, upper: 3 },
  },
  [labels.SCREENING]: {
    sample: 'small.msq',
    parameters: {
      variables: [...anxiety, ...calm],
      minRun: 4,
      maxSD: 0.25,
      missingPercent: 20,
    },
  },
  [labels.CORR_RELIABILITY]: {
    sample: 'VocabGrowth',
    parameters: pair,
  },
  [labels.HALF_RELIABILITY]: {
    sample: 'small.msq',
    parameters: { variablesA: ['active', 'alert'], variablesB: ['aroused', 'jittery'] },
  },
  [labels.HOMO_RELIABILITY]: {
    sample: 'small.msq',
    parameters: { variables: anxiety },
  },
  [labels.PCA]: {
    sample: 'NeuroCog',
    parameters: { variables: indicators, components: 2 },
  },
  [labels.CLUSTERING]: {
    sample: 'NeuroCog',
    parameters: { variables: indicators, clusters: 3, compareTo: 5, seed: 2026 },
  },
  [labels.DISCRIMINANT]: {
    sample: 'NeuroCog',
    parameters: { variables: indicators, group: 'Dx', seed: 2026 },
  },
  [labels.CCA]: {
    sample: 'NeuroCog',
    parameters: { x: ['Speed', 'Attention'], y: ['Memory', 'Visual'] },
  },
  [labels.EFA]: {
    sample: 'small.msq',
    parameters: {
      variables: [...anxiety, ...calm],
      factors: 2,
      seed: 2026,
      retention: ['map', 'ekc', 'vss'],
      scores: 'regression',
    },
  },
  [labels.CFA]: {
    sample: 'small.msq',
    parameters: {
      factors: [
        { name: 'F1', items: anxiety },
        { name: 'F2', items: calm },
      ],
    },
  },
  [labels.STRUCTURAL_EQUATION_MODEL]: {
    sample: 'NeuroCog',
    parameters: {
      equations: [
        { outcome: 'Attention', predictors: ['Speed'] },
        { outcome: 'Visual', predictors: ['Attention', 'Speed'] },
      ],
    },
  },
  [labels.ADVANCED_SEM]: {
    sample: 'small.msq',
    parameters: {
      models: JSON.stringify([
        { name: 'M1', estimator: 'ML', factors: { F1: anxiety, F2: calm } },
        {
          name: 'M2',
          estimator: 'ML',
          factors: { F1: anxiety, F2: calm },
          terms: [
            { lhs: 'F1', op: '=~', rhs: 'jittery', label: 'a' },
            { lhs: 'F1', op: '=~', rhs: 'nervous', label: 'a' },
          ],
        },
      ]),
    },
  },
  [labels.LATENT_PROFILE]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Speed', 'Attention'] },
  },
} as const satisfies Record<labels, { sample: string; parameters: object }>

export const samples = new Set(Object.values(methodCases).map((m) => m.sample))

export const partialCfaCase = {
  group: 'school',
  referenceGroup: 'Pasteur',
  factors: Object.entries(factors).map(([name, items]) => ({ name, items: [...items] })),
  estimator: 'ML',
  invariance: 'scalar',
  missing: 'listwise',
  compare: false,
  release: [{ group: 'Grant-White', item: 'x3', parameter: 'intercept' }],
} as const

export const extendedSemCases = {
  longitudinal: {
    kind: 'longitudinal',
    estimator: 'ML',
    waves: { Pre: { F: factors.A }, Post: { F: factors.B } },
  },
  secondOrderInvariance: {
    kind: 'secondOrderInvariance',
    estimator: 'ML',
    group: 'school',
    referenceGroup: 'North',
    factors,
  },
  mimic: {
    kind: 'mimic',
    estimator: 'ML',
    factors: { A: factors.A },
    causes: ['z'],
    dif: [{ item: 'x3', cause: 'z' }],
  },
  interaction: {
    kind: 'interaction',
    estimator: 'ML',
    factors: { A: factors.A, B: factors.B },
    predictor: 'A',
    moderator: 'B',
    mediator: 'm',
    outcome: 'y',
    values: [-1, 0, 1],
  },
  nonlinear: {
    estimator: 'ML',
    terms: [
      { lhs: 'm', op: '~', rhs: 'x', label: 'a' },
      { lhs: 'y', op: '~', rhs: 'm', label: 'b' },
      { lhs: 'y', op: '~', rhs: 'x', label: 'c' },
    ],
    constraints: { c: 'a*b' },
    defined: { total: 'a*b+c' },
  },
} as const

// Orthogonal columns give the two schools the same covariance and a half-unit mean shift.
export function extendedSemRows() {
  return Array.from({ length: 512 }, (_, i) => {
    function sign(mask: number, row = i): number {
      return mask ? (row & mask & 1 ? -1 : 1) * sign(mask >> 1, row >> 1) : 1
    }
    const z = sign(1) + (i < 256 ? 0 : 0.5)
    const x = z + sign(2)
    const w = z + sign(4)
    const v = z + sign(8)
    const m = x / 2 + ((x - 0.25) * (w - 0.25)) / 4 + sign(128)
    return {
      school: i < 256 ? 'North' : 'South',
      x1: x + sign(16),
      x2: x + sign(17),
      x3: x + sign(18),
      x4: w + sign(32),
      x5: w + sign(36),
      x6: w + sign(40),
      x7: v + sign(64),
      x8: v + sign(65),
      x9: v + sign(66),
      z,
      x,
      m,
      y: x / 4 + m / 2 + sign(129),
    }
  })
}

export const binaryHigher = {
  kind: 'secondOrderInvariance',
  estimator: 'WLSMV',
  group: 'sex',
  factors,
} as const

export function binaryHsRows(rows: Record<string, unknown>[]) {
  const items = Object.values(factors).flat()
  const cuts = items.map(
    (item, i) =>
      rows.reduce((sum, row) => sum + Number(row[item]), 0) / rows.length + ((i % 3) - 1) / 2,
  )
  return rows.map((row) => ({
    sex: Number(row.sex),
    ...Object.fromEntries(items.map((item, i) => [item, Number(Number(row[item]) > cuts[i])])),
  }))
}

export const constrainedPathsCase = {
  estimator: 'ML',
  group: 'Sex',
  equations: [
    { outcome: 'Attention', predictors: ['Speed'] },
    { outcome: 'Memory', predictors: ['Speed'] },
    { outcome: 'Visual', predictors: ['Attention', 'Memory', 'Speed'] },
  ],
  equalPaths: [[['Speed', 'Attention']]],
  indirectContrasts: [
    { first: ['Speed', 'Attention', 'Visual'], second: ['Speed', 'Memory', 'Visual'] },
  ],
} as const
