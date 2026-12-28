import { tx, type Translate } from '../locale'
export const statistics = (tr: Translate = tx) =>
  ({
    mean: tr('均值', 'Mean'),
    count: tr('计数', 'Count'),
    median: tr('中位数', 'Median'),
    max: tr('最大值', 'Maximum'),
    min: tr('最小值', 'Minimum'),
    sum: tr('总和', 'Sum'),
  }) as const

export const barLabels = (tr: Translate = tx) =>
  ({
    mean: tr('只显示均值', 'Mean only'),
    std: tr('只显示标准差', 'SD only'),
    both: tr('均值和标准差', 'Mean and SD'),
    none: tr('隐藏数据标签', 'Hide data labels'),
  }) as const

export const errorMultipliers = [1.96, 2.58, 3, 2, 1, 0] as const

export const statisticOptions = (tr: Translate) =>
  Object.entries(statistics(tr)).map(([value, label]) => ({
    value,
    label,
  }))
export const labelOptions = (tr: Translate) =>
  Object.entries(barLabels(tr)).map(([value, label]) => ({ value, label }))
export const errorOptions = (tr: Translate) =>
  errorMultipliers.map((value) => ({
    label: value ? tr('上下{0}倍标准差', '±{0} SD', value) : tr('不显示误差棒', 'No error bars'),
    value,
  }))

export const regressionLabels = (tr: Translate = tx) =>
  ({
    linear: tr('线性回归', 'Linear'),
    exponential: tr('指数回归', 'Exponential'),
    logarithmic: tr('对数回归', 'Logarithmic'),
    polynomial: tr('多项式回归', 'Polynomial'),
    none: tr('不绘制回归线', 'No trend line'),
  }) as const

export const normalAxis = '__stdnorm__'
export const maxQQDots = 1000

export const pieLabels = (tr: Translate = tx) =>
  ({
    count: { formatter: '{b}: {c}', label: tr('只显示计数', 'Count') },
    percent: { formatter: '{b}: {d}%', label: tr('只显示百分比', 'Percentage') },
    both: { formatter: '{b}: {c} ({d}%)', label: tr('显示计数和百分比', 'Count and percentage') },
  }) as const

export function checkRange(minY?: number, maxY?: number) {
  if (minY != null && maxY != null && minY >= maxY)
    throw new Error(tx('Y轴最大值必须大于最小值', 'The Y-axis maximum must exceed its minimum.'))
}

export function checkDistinct(names: string[]) {
  if (names.length !== new Set(names).size)
    throw new Error(tx('请选择不同的变量', 'Select different variables.'))
}
