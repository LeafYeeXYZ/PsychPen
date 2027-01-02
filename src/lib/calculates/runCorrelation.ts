import type { DataRow } from '../../types'
import { getLanguage } from '../locale'
import type { PearsonOptions } from './analysisOptions'
import {
  buildMatrix,
  matrixInput,
  type CorrelationOptions,
  type MatrixOptions,
} from './correlationReports'
import { tableInput } from './correlationTable'
import type { CorrelationTableValues } from './correlationTableOptions'
import { permutationOptions, runPermutation } from './runPermutation'
import { runWorker } from './task'

type MatrixReport = ReturnType<typeof buildMatrix>

function runMatrix(input: Parameters<typeof buildMatrix>[0], signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (!('stars' in input) && input.options.method === 'pearson') {
    const options = permutationOptions(input.options)
    if (options) {
      const { variables: labels, missing, correction, alpha = 0.05 } = input.options
      return runPermutation(
        { kind: 'correlation', data: input.data, labels, options, missing, correction, alpha },
        signal,
      )
    }
  }
  const k = input.data.length
  const items = 'itemCount' in input ? input.itemCount : 0
  // Pairwise deletion may require new ranks or control regressions for every pair.
  if (
    signal &&
    typeof Worker !== 'undefined' &&
    (input.options.missing === 'pairwise' ||
      k > 20 ||
      input.data[0].length * (k * k + items) > 200_000)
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

export function correlationTableReport(
  rows: DataRow[],
  options: CorrelationTableValues,
  signal?: AbortSignal,
) {
  signal?.throwIfAborted()
  return runMatrix(tableInput(rows, options), signal)
}

function matrixMethod<T>(prepare: (options: T) => MatrixOptions) {
  function calculate(rows: DataRow[], options: T): MatrixReport
  function calculate(
    rows: DataRow[],
    options: T,
    signal: AbortSignal,
  ): MatrixReport | Promise<MatrixReport>
  function calculate(rows: DataRow[], options: T, signal?: AbortSignal) {
    signal?.throwIfAborted()
    return runMatrix(matrixInput(rows, prepare(options)), signal)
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
  signal.throwIfAborted()
  const result = await runMatrix(
    matrixInput(rows, { ...input, correction, method: 'partial' }),
    signal,
  )
  signal.throwIfAborted()
  return result
}
