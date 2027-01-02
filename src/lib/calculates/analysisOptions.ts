import { tx, type Translate } from '../locale.ts'
// Forms and assistant tools must accept the same option values.
export const metricKeys = [
  'count',
  'unique',
  'total',
  'mean',
  'median',
  'std',
  'variance',
  'q1',
  'q2',
  'q3',
  'mode',
  'min',
  'max',
  'range',
] as const
export const descriptionKeys = [
  ...metricKeys,
  'se',
  'ci',
  'iqr',
  'cv',
  'mad',
  'skewness',
  'excess',
  'percentiles',
  'percentileRanks',
] as const
export type Metric = (typeof descriptionKeys)[number]
export const metricLabels = (tr: Translate = tx): Record<Metric, string> => ({
  count: tr('有效值数', 'Valid n'),
  unique: tr('唯一值数', 'Distinct values'),
  total: tr('总和', 'Sum'),
  mean: tr('均值', 'Mean'),
  median: tr('中位数', 'Median'),
  std: tr('标准差', 'Standard deviation'),
  variance: tr('方差', 'Variance'),
  q1: tr('Q1(25%分位数)', 'Q1 (25th percentile)'),
  q2: tr('Q2(50%分位数)', 'Q2 (50th percentile)'),
  q3: tr('Q3(75%分位数)', 'Q3 (75th percentile)'),
  mode: tr('众数', 'Mode'),
  min: tr('最小值', 'Minimum'),
  max: tr('最大值', 'Maximum'),
  range: tr('极差', 'Range'),
  se: tr('均值标准误', 'SE of the mean'),
  ci: tr('均值置信区间', 'Mean confidence interval'),
  iqr: tr('四分位距', 'Interquartile range'),
  cv: tr('变异系数', 'Coefficient of variation'),
  mad: tr('绝对离差中位数', 'Median absolute deviation'),
  skewness: tr('偏度', 'Skewness'),
  excess: tr('超额峰度', 'Excess kurtosis'),
  percentiles: tr('自定义百分位数', 'Custom percentiles'),
  percentileRanks: tr('百分等级', 'Percentile ranks'),
})

export const postHocKeys = ['Scheffe', 'Bonferroni', 'Tukey'] as const
type PostHoc = (typeof postHocKeys)[number]
export const postHocLabels = (tr: Translate = tx): Record<PostHoc, string> => ({
  Scheffe: tr('Scheffe 事后检验', 'Scheffé'),
  Bonferroni: tr('Bonferroni 事后检验', 'Bonferroni'),
  Tukey: tr("Tukey's HSD 事后检验", 'Tukey’s HSD'),
})

export const regressionKeys = [
  'standard',
  'stepwise-fwd',
  'stepwise-bwd',
  'stepwise-both',
  'sequence',
] as const
type RegressionMethod = (typeof regressionKeys)[number]
export const regressionLabels = (tr: Translate = tx): Record<RegressionMethod, string> => ({
  standard: tr('标准回归 (同时进入)', 'Simultaneous entry'),
  'stepwise-fwd': tr('逐步回归 (向前选择)', 'Forward selection'),
  'stepwise-bwd': tr('逐步回归 (向后剔除)', 'Backward elimination'),
  'stepwise-both': tr('逐步回归 (双向选择)', 'Bidirectional stepwise'),
  sequence: tr('序列回归 (分层回归)', 'Sequential entry'),
})

export type DescriptionOptions = import('psychpen/descriptive').ExtendedDescriptiveOptions & {
  type: 'peer' | 'independent'
  variable?: string
  group?: string
  variables?: string[]
  statistic: Metric[]
}
export type OneWayAnovaOptions = { value: string; group: string; method?: PostHoc[] }
export type PeerAnovaOptions = { value: string[]; method?: PostHoc[] }
export type MissingMode = NonNullable<
  import('psychpen/correlation').CorrelationPairOptions['missing']
>
export type ComparisonOptions = {
  design?: 'independent' | 'shared' | 'distinct'
  x: string
  y: string
  group?: string
  z?: string
  w?: string
}

export function comparisonColumns({
  design = 'independent',
  x,
  y,
  group,
  z,
  w,
}: ComparisonOptions) {
  if (design === 'independent' && group && !z && !w) return { numeric: [x, y], groups: [group] }
  if (design === 'shared' && z && !group && !w) return { numeric: [x, y, z], groups: [] }
  if (design === 'distinct' && z && w && !group) return { numeric: [x, y, z, w], groups: [] }
  throw new Error(
    tx('请核对比较方式和所选变量', 'Check the variables for the selected comparison.'),
  )
}
export type PearsonOptions = {
  missing?: MissingMode
  variable: string[]
  alpha: number
  correction?: import('./adjust').Correction
}
export type MultiLinearOptions = { x: string[]; y: string; method: RegressionMethod }

export const adjustments = ['holm', 'bonferroni', 'BH'] as const
export const adjustmentLabels = { holm: 'Holm', bonferroni: 'Bonferroni', BH: 'Benjamini–Hochberg' }
export const rankDirections = (tr: Translate = tx) => ({
  'two.sided': tr('双侧', 'Two-sided'),
  less: tr('左侧（第一项偏小）', 'Left-tailed (first lower)'),
  greater: tr('右侧（第一项偏大）', 'Right-tailed (first higher)'),
})

export const extractionKeys = ['minres', 'pa', 'ml'] as const
export const extractionLabels = (tr: Translate = tx) => ({
  minres: tr('最小残差法', 'Minimum residual'),
  pa: tr('主轴法', 'Principal axis'),
  ml: tr('极大似然法', 'Maximum likelihood'),
})
export const rotationKeys = ['geominQ', 'oblimin', 'promax', 'varimax', 'target', 'none'] as const
export const rotationLabels = (tr: Translate = tx) => ({
  geominQ: tr('Geomin 斜交旋转', 'Geomin (oblique)'),
  oblimin: tr('Oblimin 斜交旋转', 'Oblimin (oblique)'),
  promax: tr('Promax 斜交旋转', 'Promax (oblique)'),
  varimax: tr('Varimax 正交旋转', 'Varimax (orthogonal)'),
  target: tr('目标旋转（斜交）', 'Target (oblique)'),
  none: tr('不旋转', 'No rotation'),
})

export const cfaEstimators = ['MLR', 'ML', 'WLSMV'] as const
export { invarianceLevels } from 'psychpen/sem'
