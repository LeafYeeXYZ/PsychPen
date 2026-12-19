export const statistics = {
  mean: '均值',
  count: '计数',
  median: '中位数',
  max: '最大值',
  min: '最小值',
  sum: '总和',
} as const

export const barLabels = {
  mean: '只显示均值',
  std: '只显示标准差',
  both: '均值和标准差',
  none: '隐藏数据标签',
} as const

export const errorMultipliers = [1.96, 2.58, 3, 2, 1, 0] as const

export const statisticOptions = Object.entries(statistics).map(([value, label]) => ({
  value,
  label,
}))
export const labelOptions = Object.entries(barLabels).map(([value, label]) => ({ value, label }))
export const errorOptions = errorMultipliers.map((value) => ({
  label: value ? `上下${value}倍标准差` : '不显示误差棒',
  value,
}))

export const regressionLabels = {
  linear: '线性回归',
  exponential: '指数回归',
  logarithmic: '对数回归',
  polynomial: '多项式回归',
  none: '不绘制回归线',
} as const

export const wordSizes = { min: 12, max: 60 }
export const wordShapes = {
  circle: '圆形',
  cardioid: '心形',
  diamond: '菱形',
  'triangle-forward': '倒三角形',
  triangle: '三角形',
  pentagon: '五边形',
  star: '星形',
} as const
export const wordRotations = {
  x: '水平',
  y: '水平/垂直',
  z: '水平/垂直/倾斜',
} as const
export const wordFilters = [
  {
    value: '__punctuation',
    label: '标点符号',
    reg: /[\p{P}\p{S}\u2000-\u206F\u2E00-\u2E7F\u3000-\u303F]/u,
  },
  { value: '__number', label: '数字', reg: /\d/ },
  { value: '__english', label: '英文', reg: /[a-zA-Z]/ },
  { value: '__single', label: '单个字', reg: /^.$/u },
  { value: '__nonChinese', label: '非中文常见字', reg: /[^\u4e00-\u9fa5]/ },
] as const

export const normalAxis = '__stdnorm__'
export const maxQQDots = 1000

export const pieLabels = {
  count: { formatter: '{b}: {c}', label: '只显示计数' },
  percent: { formatter: '{b}: {d}%', label: '只显示百分比' },
  both: { formatter: '{b}: {c} ({d}%)', label: '显示计数和百分比' },
} as const

export function checkRange(minY?: number, maxY?: number) {
  if (minY != null && maxY != null && minY >= maxY) throw new Error('Y轴最大值必须大于最小值')
}

export function checkDistinct(names: string[]) {
  if (names.length !== new Set(names).size) throw new Error('请选择不同的变量')
}
