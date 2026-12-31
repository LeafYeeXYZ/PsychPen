import type { Correction } from 'psychpen/distributions'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { getLanguage, tx } from '../locale'
import type { AnalysisOutput } from './analysisResult'
import { completeRows } from './groups'
import { runWorker } from './task'

export type Within = { name: string; levels: string[] }
export interface MultiOptions {
  value?: string
  between?: string[]
  within?: Within[]
  variables?: string[]
  marginal?: string[]
  test?: string[]
  by?: string[]
  correction?: Correction
  x?: string
  line?: string
  facet?: string
  hold?: { name: string; level: string }[]
  error?: 'ci' | 'se' | 'none'
}

export function factorialInput(rows: DataRow[], opt: MultiOptions) {
  const { between = [], within = [], variables = [], value } = opt
  if (within.length + between.length < 2)
    throw new Error(tx('至少需要两个因素', 'Specify at least two factors'))
  const numeric = value ? [value] : variables
  if (
    !numeric.length ||
    numeric.some((v) => !v) ||
    (within.length && within.reduce((n, f) => n * f.levels.length, 1) !== numeric.length)
  )
    throw new Error(
      tx(
        '每个组内组合都需要一列测量',
        'Assign one measurement to every within-subjects combination',
      ),
    )
  const valid = completeRows(rows, numeric, between)
  const groups = Object.fromEntries(
    between.map((name) => [name, valid.map((row) => String(row[name]))]),
  )
  const samples = numeric.map((name) => valid.map((row) => numericValue(row[name])))
  return { groups, samples, opt, total: rows.length }
}
export type FactorialJob = ReturnType<typeof factorialInput>

export async function runFactorial(rows: DataRow[], opt: MultiOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const input = factorialInput(rows, opt)
  if (typeof Worker === 'undefined') {
    const { buildFactorial } = await import('./multiReport')
    signal.throwIfAborted()
    return buildFactorial(input)
  }
  return runWorker<AnalysisOutput>(
    () =>
      new Worker(new URL('./factorial.worker.ts', import.meta.url), {
        type: 'module',
        name: 'psychpen-' + getLanguage(),
      }),
    input,
    signal,
  )
}
