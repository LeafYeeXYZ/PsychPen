import {
  exploratory,
  omega,
  type FactorInput,
} from '../packages/psychpen/src/core/factors/index.ts'
import { correlation, type Matrix } from '../packages/psychpen/src/core/matrix.ts'
import { polyMatrix } from '../packages/psychpen/src/core/ordinal.ts'
import { intraclass } from '../packages/psychpen/src/core/reliability/icc.ts'
import { comparisons, reference } from './numericReference.ts'

type Solution = Pick<FactorInput, 'rotation' | 'extraction'> & {
  items: Matrix
  phi: Matrix
  structure: Matrix
  variance: Matrix
  fit: number[]
}
const {
  cases,
  reliability,
  icc: iccCases,
}: {
  cases: {
    adjusted: boolean
    k: number
    r: Matrix
    ordinal: boolean
    columns: Matrix
    summary: number[]
    spectrum: Matrix
    solutions: Solution[]
  }[]
  reliability: { value: number; k: number; columns: Matrix }[]
  icc: { result: Matrix; columns: Matrix }[]
} = JSON.parse(reference('factorReference'))
const { check, report } = comparisons()
const defaults = comparisons()
for (const { adjusted, k, r, ordinal, columns, summary, spectrum, solutions } of cases) {
  const compare = adjusted ? check : defaults.check
  const defaultOrdinal = ordinal && !adjusted
  const data = columns.map((col) => Float64Array.from(col))
  const id = (ordinal ? 'ordinal' : 'pearson') + ' ' + k
  compare(
    'r',
    (ordinal ? polyMatrix(data) : correlation(data)).flat(),
    r.flat(),
    defaultOrdinal ? 3e-5 : 1e-8,
    id,
  )
  for (const expected of solutions) {
    const { rotation, extraction } = expected
    const actual = exploratory({
      columns: data,
      ordinal,
      requested: k,
      compare: [],
      rotation,
      extraction,
      iterations: 40,
      seed: 2026,
    })
    const context = [id, extraction, rotation].join(' ')
    if (expected === solutions[0]) {
      compare(
        'summary',
        [actual.kmo, actual.chi, actual.df, actual.pValue, actual.suggested],
        summary,
        defaultOrdinal ? 4e-5 : 5e-6,
        context,
      )
      compare(
        'eigen',
        actual.spectrum.flatMap((row) => row.slice(0, 2)),
        spectrum.flatMap((row) => row.slice(0, 2)),
        defaultOrdinal ? 4e-5 : 5e-6,
        context,
      )
      compare(
        'parallel',
        actual.spectrum.map((row) => row[2]),
        spectrum.map((row) => row[2]),
        0.00005,
        context,
      )
    }
    // R's default stopping criteria can shift communalities and rotation angles.
    let tolerance = 5e-5
    if (!adjusted) {
      if (extraction === 'pa') tolerance = 0.015
      else if (rotation === 'varimax') tolerance = 0.005
      else if (ordinal) tolerance = 5e-4
    }
    for (const key of ['items', 'structure', 'phi', 'variance', 'fit'] as const)
      compare(key, actual[key].flat(), expected[key].flat(), tolerance, context)
  }
}
reliability.forEach(({ value, k, columns }, i) => {
  const actual = omega(
    columns.map((col) => Float64Array.from(col)),
    k,
  )
  check('omega', [actual.value], [value], 0.00002, String(i))
})
iccCases.forEach(({ columns, result }, i) => {
  check(
    'icc',
    intraclass(columns).flatMap(({ icc, f, df1, df2, p, low, high }) => [
      icc,
      f,
      df1,
      df2,
      p,
      low,
      high,
    ]),
    result.flat(),
    1e-8,
    String(i),
  )
})
console.log('R defaults')
defaults.report()
console.log('Adjusted EFA and other checks')
report()
