import type { OutlierOptions } from 'psychpen/outliers'

export const outlierMethods = ['z', 'iqr', 'mad', 'mahalanobis'] as const
export const outlierDefaults = { methods: outlierMethods, z: 3, iqr: 1.5, mad: 3.5, alpha: 0.001 }
export type OutlierSettings = OutlierOptions & { variables: string[] }
