import { STATISTICS_SUB_PAGES_LABELS as labels } from '../../src/lib/catalog'

const waves = ['前测', '中测', '后测']
const pair = { variables: ['前测', '后测'] }
const groups = { value: '后测', group: '年级' }
const tTest = { alpha: 0.05, alternative: 'two.sided', expect: 0 }
const between = { ...tTest, dataVar: '后测', groupVar: '组别' }
const motivation = ['动机1', '动机2', '动机3', '动机4']
const efficacy = ['效能1', '效能2', '效能3', '效能4']
const path = { x: '支持', m: '动机', y: '投入' }
const bootstrap = { B: 1000, seed: 2026 }

export const methodCases: Record<
  labels,
  { sample: 'practice' | 'mixed' | 'profiles'; parameters: object }
> = {
  [labels.DESCRIPTION]: {
    sample: 'practice',
    parameters: {
      variables: ['动机', '效能', '投入'],
      statistic: ['count', 'mean', 'std', 'min', 'max'],
    },
  },
  [labels.FREQUENCY]: {
    sample: 'practice',
    parameters: { variable: '年级', kind: 'uniform' },
  },
  [labels.CROSS_TAB]: {
    sample: 'practice',
    parameters: { row: '组别', column: '再次达标' },
  },
  [labels.MCNEMAR]: {
    sample: 'practice',
    parameters: { variables: ['首次达标', '再次达标'] },
  },
  [labels.ONE_SAMPLE_T_TEST]: {
    sample: 'practice',
    parameters: { ...tTest, variable: '前测', expect: 65 },
  },
  [labels.TWO_SAMPLE_T_TEST]: {
    sample: 'practice',
    parameters: between,
  },
  [labels.PEER_SAMPLE_T_TEST]: {
    sample: 'practice',
    parameters: { ...tTest, variable1: '后测', variable2: '前测' },
  },
  [labels.WELCH_T_TEST]: {
    sample: 'practice',
    parameters: between,
  },
  [labels.ONE_WAY_ANOVA]: {
    sample: 'practice',
    parameters: { ...groups, method: ['Tukey'] },
  },
  [labels.WELCH_ANOVA]: {
    sample: 'practice',
    parameters: groups,
  },
  [labels.PEER_ANOVA]: {
    sample: 'practice',
    parameters: { value: waves },
  },
  [labels.TWO_WAY_ANOVA]: {
    sample: 'practice',
    parameters: { value: '后测', factorA: '年级', factorB: '组别' },
  },
  [labels.FACTORIAL_ANOVA]: {
    sample: 'practice',
    parameters: {
      value: '后测',
      between: ['年级', '组别', '首次达标'],
      test: ['组别'],
      by: ['年级'],
      facet: '首次达标',
    },
  },
  [labels.FACTORIAL_REPEATED_ANOVA]: {
    sample: 'practice',
    parameters: {
      between: ['组别'],
      within: [
        { name: 'Scale', levels: ['A', 'B'] },
        { name: 'Item', levels: ['1', '2', '3', '4'] },
      ],
      variables: [...motivation, ...efficacy],
      test: ['Item'],
      by: ['Scale'],
      facet: 'Item',
    },
  },
  [labels.MIXED_ANOVA]: {
    sample: 'practice',
    parameters: { variables: waves, group: '组别' },
  },
  [labels.ANCOVA]: {
    sample: 'practice',
    parameters: { value: '后测', group: '组别', controls: ['前测'] },
  },
  [labels.MANOVA]: {
    sample: 'practice',
    parameters: { variables: ['后测', '投入'], group: '组别' },
  },
  [labels.MANN_WHITNEY]: {
    sample: 'practice',
    parameters: { value: '后测', group: '组别' },
  },
  [labels.WILCOXON]: {
    sample: 'practice',
    parameters: pair,
  },
  [labels.KRUSKAL_WALLIS]: {
    sample: 'practice',
    parameters: groups,
  },
  [labels.FRIEDMAN]: {
    sample: 'practice',
    parameters: { variables: waves },
  },
  [labels.SHAPIRO]: {
    sample: 'practice',
    parameters: { variables: ['前测', '后测'] },
  },
  [labels.KOLMOGOROV_SMIRNOV_TEST]: {
    sample: 'practice',
    parameters: pair,
  },
  [labels.KURTOSIS_SKEWNESS]: {
    sample: 'practice',
    parameters: pair,
  },
  [labels.LEVENE_TEST]: {
    sample: 'practice',
    parameters: { dataVar: '后测', groupVar: '组别', center: 'median' },
  },
  [labels.PEARSON_CORRELATION_TEST]: {
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], alpha: 0.05, correction: 'holm' },
  },
  [labels.SPEARMAN]: {
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], correction: 'holm' },
  },
  [labels.PARTIAL_CORRELATION]: {
    sample: 'practice',
    parameters: { variables: ['动机', '效能', '投入'], controls: ['前测'] },
  },
  [labels.CORRELATION_DIFFERENCE]: {
    sample: 'practice',
    parameters: { x: '动机', y: '投入', group: '组别' },
  },
  [labels.LOGISTIC]: {
    sample: 'practice',
    parameters: { y: '再次达标', x: ['前测', '动机'], event: '1' },
  },
  [labels.ROC]: {
    sample: 'practice',
    parameters: { y: '再次达标', score: '中测', event: '1' },
  },
  [labels.ONE_LINEAR_REGRESSION]: {
    sample: 'practice',
    parameters: { independent_var: '前测', dependent_var: '后测' },
  },
  [labels.MULTI_LINEAR_REGRESSION]: {
    sample: 'practice',
    parameters: { x: ['前测', '动机', '效能'], y: '后测', method: 'standard' },
  },
  [labels.BLOCK_REGRESSION]: {
    sample: 'practice',
    parameters: { blocks: [['前测'], ['动机', '效能']], y: '后测' },
  },
  [labels.SIMPLE_MEDIATOR_TEST]: {
    sample: 'practice',
    parameters: { ...path, ...bootstrap },
  },
  [labels.MULTIPLE_MEDIATION]: {
    sample: 'practice',
    parameters: {
      x: '支持',
      mediators: ['动机', '效能'],
      model: 'parallel',
      y: '投入',
      ...bootstrap,
    },
  },
  [labels.MODERATION]: {
    sample: 'practice',
    parameters: { x: '动机', w: '支持', y: '投入', kind: 'continuous' },
  },
  [labels.MODERATED_MEDIATION]: {
    sample: 'practice',
    parameters: { ...path, w: '效能', stage: 'first', ...bootstrap },
  },
  [labels.MULTILEVEL_MODEL]: {
    sample: 'mixed',
    parameters: { cluster: '被试', within: ['投入'], y: '表现' },
  },
  [labels.LINEAR_MIXED_MODEL]: {
    sample: 'mixed',
    parameters: { subject: '被试', time: '时间', group: '组别', reference: '对照组', y: '表现' },
  },
  [labels.ICC]: {
    sample: 'practice',
    parameters: { variables: ['评分甲', '评分乙'] },
  },
  [labels.KAPPA]: {
    sample: 'practice',
    parameters: { variables: ['分类甲', '分类乙'] },
  },
  [labels.ITEM_ANALYSIS]: {
    sample: 'practice',
    parameters: { variables: motivation, lower: 1, upper: 5 },
  },
  [labels.CORR_RELIABILITY]: {
    sample: 'practice',
    parameters: pair,
  },
  [labels.HALF_RELIABILITY]: {
    sample: 'practice',
    parameters: { variablesA: ['动机1', '动机3'], variablesB: ['动机2', '动机4'] },
  },
  [labels.HOMO_RELIABILITY]: {
    sample: 'practice',
    parameters: { variables: motivation },
  },
  [labels.EFA]: {
    sample: 'practice',
    parameters: { variables: [...motivation, ...efficacy], factors: 2, seed: 2026 },
  },
  [labels.CFA]: {
    sample: 'practice',
    parameters: {
      factors: [
        { name: 'F1', items: motivation },
        { name: 'F2', items: efficacy },
      ],
    },
  },
  [labels.STRUCTURAL_EQUATION_MODEL]: {
    sample: 'practice',
    parameters: {
      equations: [
        { outcome: '动机', predictors: ['支持'] },
        { outcome: '投入', predictors: ['动机', '支持'] },
      ],
    },
  },
  [labels.LATENT_PROFILE]: {
    sample: 'profiles',
    parameters: { variables: ['动机', '效能'] },
  },
}
