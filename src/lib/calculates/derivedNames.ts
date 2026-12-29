import type { ALLOWED_DISCRETE_METHODS, Variable } from '../../types'

type Settings = NonNullable<Variable['subVars']>
const suffixes: Record<ALLOWED_DISCRETE_METHODS, string> = {
  等宽: 'equal_width',
  等频: 'equal_frequency',
  聚类分析: 'kmeans',
}

// Formulas and replay depend on the suffix language chosen when each column was created.
export function derivedNames(name: string, options: Settings) {
  const { standard, center, discrete, english } = options
  return {
    standard: standard ? name + (english?.includes('standard') ? '_z' : '_标准化') : undefined,
    center: center ? name + (english?.includes('center') ? '_centered' : '_中心化') : undefined,
    discrete: discrete
      ? name +
        '_' +
        (english?.includes('discrete') ? suffixes[discrete.method] : discrete.method + '离散')
      : undefined,
  }
}
