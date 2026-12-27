// 页面选项和助手的工具参数使用同一组枚举。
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
export type Metric = (typeof metricKeys)[number]
export const metricLabels: Record<Metric, string> = {
  count: '有效值数',
  unique: '唯一值数',
  total: '总和',
  mean: '均值',
  median: '中位数',
  std: '标准差',
  variance: '方差',
  q1: 'Q1(25%分位数)',
  q2: 'Q2(50%分位数)',
  q3: 'Q3(75%分位数)',
  mode: '众数',
  min: '最小值',
  max: '最大值',
  range: '极差',
}

export const postHocKeys = ['Scheffe', 'Bonferroni', 'Tukey'] as const
type PostHoc = (typeof postHocKeys)[number]
export const postHocLabels: Record<PostHoc, string> = {
  Scheffe: 'Scheffe 事后检验',
  Bonferroni: 'Bonferroni 事后检验',
  Tukey: "Tukey's HSD 事后检验",
}

export const regressionKeys = [
  'standard',
  'stepwise-fwd',
  'stepwise-bwd',
  'stepwise-both',
  'sequence',
] as const
type RegressionMethod = (typeof regressionKeys)[number]
export const regressionLabels: Record<RegressionMethod, string> = {
  standard: '标准回归 (同时进入)',
  'stepwise-fwd': '逐步回归 (向前选择)',
  'stepwise-bwd': '逐步回归 (向后剔除)',
  'stepwise-both': '逐步回归 (双向选择)',
  sequence: '序列回归 (分层回归)',
}

export type DescriptionOptions = {
  type: 'peer' | 'independent'
  variable?: string
  group?: string
  variables?: string[]
  statistic: Metric[]
}
export type OneWayAnovaOptions = { value: string; group: string; method?: PostHoc[] }
export type PeerAnovaOptions = { value: string[]; method?: PostHoc[] }
export type PearsonOptions = {
  variable: string[]
  alpha: number
  correction?: import('./adjust').Correction
}
export type MultiLinearOptions = { x: string[]; y: string; method: RegressionMethod }

export const adjustments = ['holm', 'bonferroni', 'BH'] as const
export const adjustmentLabels = { holm: 'Holm', bonferroni: 'Bonferroni', BH: 'Benjamini–Hochberg' }
export const rankDirections = {
  'two.sided': '双侧',
  less: '左侧（第一项偏小）',
  greater: '右侧（第一项偏大）',
}

export const extractionKeys = ['minres', 'pa', 'ml'] as const
export const extractionLabels = { minres: '最小残差法', pa: '主轴法', ml: '极大似然法' }
export const rotationKeys = ['geominQ', 'oblimin', 'promax', 'varimax', 'none'] as const
export const rotationLabels = {
  geominQ: 'Geomin 斜交旋转',
  oblimin: 'Oblimin 斜交旋转',
  promax: 'Promax 斜交旋转',
  varimax: 'Varimax 正交旋转',
  none: '不旋转',
}

export const cfaEstimators = ['MLR', 'ML', 'WLSMV'] as const
export const invarianceLevels = ['configural', 'metric', 'scalar', 'strict'] as const
