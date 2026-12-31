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
  [labels.BINOMIAL]: {
    sample: 'NeuroCog',
    parameters: { variable: 'Sex', event: 'Male', proportion: 0.6 },
  },
  [labels.TWO_PROPORTIONS]: {
    sample: 'ADHD_df',
    parameters: { variable: 'distract', event: '1', group: 'group' },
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
  [labels.ONE_WAY_ANOVA]: {
    sample: 'NeuroCog',
    parameters: { ...groups, method: ['Tukey'] },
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
  [labels.PEARSON_CORRELATION_TEST]: {
    sample: 'NeuroCog',
    parameters: { variables: ['Attention', 'Verbal', 'Visual'], alpha: 0.05, correction: 'holm' },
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
    parameters: { x: 'Attention', y: 'Visual', group: 'Sex' },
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
