export * from './core/base.ts'

export * from './core/groups.ts'
export { kmeans1d } from './core/kmeans.ts'

import { sum, mean, median, quantile, mode, vari, std } from './core/base.ts'
import { vector } from './validation.ts'

/** Sample SD and variance use n − 1. Quartiles use linear interpolation. */
export function describe(values: number[]) {
  vector(values)
  const sorted = values.toSorted((a, b) => a - b)
  return {
    n: values.length,
    unique: new Set(values).size,
    sum: sum(values),
    mean: mean(values),
    median: median(sorted, true),
    q1: quantile(sorted, 0.25, true),
    q3: quantile(sorted, 0.75, true),
    mode: mode(values),
    sd: values.length > 1 ? std(values) : NaN,
    variance: values.length > 1 ? vari(values) : NaN,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    range: sorted[sorted.length - 1] - sorted[0],
  }
}

export * from './core/plotDistributions.ts'
