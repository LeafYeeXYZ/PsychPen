// Compiled in an isolated installation with no Node, DOM or app types.
import { linearRegression, pearson, spearman, power, type CFAOptions } from 'psychpen'
import { cfa, sem } from 'psychpen/sem'

export function quickStart(x: number[], y: number[]) {
  const { r } = pearson(x, y)
  const { rho } = spearman(x, y)
  const { coefficients, r2 } = linearRegression(x, y)
  return { r, rho, coefficients, r2 } satisfies {
    r: number
    rho: number
    coefficients: number[]
    r2: number
  }
}

interface RecordRow {
  M1: number
  M2: number
  M3: number | null
  E1: number
  E2: number
  E3: number
}

export function latent(data: readonly RecordRow[]) {
  const options: CFAOptions = {
    factors: { motivation: ['M1', 'M2', 'M3'], engagement: ['E1', 'E2', 'E3'] },
    estimator: 'MLR',
  }
  const { fit, loadings } = cfa(data, options)
  const { paths } = sem(data, { ...options, equations: { engagement: ['motivation'] } })
  const values: number[] = [fit.cfi, fit.rmsea, loadings[1].estimate, paths[0].standardized]
  return values
}

export const sampleSize: number = (
  await power({ kind: 'correlation', mode: 'size', effect: 0.3, target: 0.8, alpha: 0.05 })
).n
// @ts-expect-error The public declarations must reject nonnumeric columns.
export const invalid = () => spearman(['1'], [2])
