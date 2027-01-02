import type { DataRow, Variable } from '../../types'
import { getLanguage, tx } from '../locale'
import type { AnalysisOutput } from './analysisResult'
import type { ClusteringOptions } from './clusteringReport'
import { derivedNames } from './derivedNames'
import type { DiscriminantOptions } from './discriminantReport'
import { complete, type MultivariateSample } from './multivariateData'
import type { CCAOptions, PCAOptions } from './ordinationReport'
import { runWorker } from './task'

type Analysis =
  | { method: 'PCA'; options: PCAOptions }
  | { method: 'CCA'; options: CCAOptions }
  | { method: 'CLUSTERING'; options: ClusteringOptions }
  | { method: 'DISCRIMINANT'; options: DiscriminantOptions }
export type MultivariateJob = Analysis & { rows: MultivariateSample }

function report(rows: DataRow[], job: Analysis, signal: AbortSignal) {
  signal.throwIfAborted()
  // Project only the selected columns and reject oversized trees before cloning data.
  const sample = complete(
    rows,
    job.method === 'CCA' ? [...job.options.x, ...job.options.y] : job.options.variables,
    job.method === 'DISCRIMINANT' ? job.options.group : undefined,
    job.method === 'CLUSTERING' && job.options.method === 'hierarchical' ? 5000 : undefined,
  )
  const input: MultivariateJob = { ...job, rows: sample }
  return runWorker<AnalysisOutput>(
    () =>
      new Worker(new URL('./multivariate.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}

export function pcaReport(rows: DataRow[], options: PCAOptions, signal: AbortSignal) {
  return report(rows, { method: 'PCA', options }, signal)
}
export function ccaReport(rows: DataRow[], options: CCAOptions, signal: AbortSignal) {
  return report(rows, { method: 'CCA', options }, signal)
}
export function clusteringReport(rows: DataRow[], options: ClusteringOptions, signal: AbortSignal) {
  return report(rows, { method: 'CLUSTERING', options }, signal)
}
export function discriminantReport(
  rows: DataRow[],
  options: DiscriminantOptions,
  signal: AbortSignal,
  columns: Variable[],
) {
  const source = new Map<string, string>()
  for (const column of columns) {
    if (column.dummySource) source.set(column.name, column.dummySource)
    if (column.subVars)
      for (const name of Object.values(derivedNames(column.name, column.subVars)))
        if (name) source.set(name, column.name)
  }
  const predictors = new Set(options.variables.map((key) => source.get(key) ?? key))
  const group = source.get(options.group) ?? options.group
  if (predictors.has(group))
    throw new Error(
      tx(
        '组别和预测变量不能来自同一列',
        'The group and predictors must come from different columns.',
      ),
    )
  for (const column of columns) {
    if (column.missingMethod && (column.name === group || predictors.has(column.name)))
      throw new Error(
        tx(
          '请先关闭「{0}」的全样本插值，以免验证折的数据参与训练。',
          'Disable full-sample imputation for “{0}” to keep held-out data out of training.',
          column.name,
        ),
      )
  }
  return report(rows, { method: 'DISCRIMINANT', options }, signal)
}
