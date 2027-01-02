import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import type { PearsonOptions } from './analysisOptions'
import {
  buildMatrix,
  matrixInput,
  type CorrelationOptions,
  type MatrixOptions,
} from './correlationReports'
import { runWorker } from './task'

type MatrixReport = ReturnType<typeof buildMatrix>

function runMatrix(rows: DataRow[], options: MatrixOptions, signal?: AbortSignal) {
  signal?.throwIfAborted()
  const input = matrixInput(rows, options)
  const k = options.variables.length
  // Pairwise deletion may require new ranks or control regressions for every pair.
  if (
    signal &&
    typeof Worker !== 'undefined' &&
    (options.missing === 'pairwise' || k > 20 || rows.length * k * k > 200_000)
  ) {
    return runWorker<MatrixReport>(
      () =>
        new Worker(new URL('./correlation.worker.ts', import.meta.url), {
          type: 'module',
          name: 'psychpen-' + getLanguage(),
        }),
      input,
      signal,
    )
  }
  return buildMatrix(input)
}

function matrixMethod<T>(prepare: (options: T) => MatrixOptions) {
  function calculate(rows: DataRow[], options: T): MatrixReport
  function calculate(
    rows: DataRow[],
    options: T,
    signal: AbortSignal,
  ): MatrixReport | Promise<MatrixReport>
  function calculate(rows: DataRow[], options: T, signal?: AbortSignal) {
    return runMatrix(rows, prepare(options), signal)
  }
  return calculate
}

export const pearsonAnalysis = matrixMethod<PearsonOptions>(({ variable, ...options }) => ({
  ...options,
  variables: variable,
  method: 'pearson',
}))
export const spearmanAnalysis = matrixMethod<CorrelationOptions>((options) => ({
  ...options,
  method: 'spearman',
}))
export const kendallAnalysis = matrixMethod<CorrelationOptions>((options) => ({
  ...options,
  method: 'kendall',
}))

export async function partialAnalysis(
  rows: DataRow[],
  { correction = 'holm', ...input }: CorrelationOptions & { controls: string[] },
  signal: AbortSignal,
) {
  const result = await runMatrix(rows, { ...input, correction, method: 'partial' }, signal)
  signal.throwIfAborted()
  return result
}
