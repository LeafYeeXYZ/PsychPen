// node tests/factorReference.ts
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
for (const { k, r, ordinal, columns, summary, spectrum, solutions } of cases) {
  const data = columns.map((col) => Float64Array.from(col))
  const id = (ordinal ? 'ordinal' : 'pearson') + ' ' + k
  check('r', (ordinal ? polyMatrix(data) : correlation(data)).flat(), r.flat(), 1e-8, id)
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
      check(
        'summary',
        [actual.kmo, actual.chi, actual.df, actual.pValue, actual.suggested],
        summary,
        0.000005,
        context,
      )
      check(
        'eigen',
        actual.spectrum.flatMap((row) => row.slice(0, 2)),
        spectrum.flatMap((row) => row.slice(0, 2)),
        0.000005,
        context,
      )
      check(
        'parallel',
        actual.spectrum.map((row) => row[2]),
        spectrum.map((row) => row[2]),
        0.00005,
        context,
      )
    }
    for (const key of ['items', 'structure', 'phi', 'variance', 'fit'] as const)
      check(key, actual[key].flat(), expected[key].flat(), 0.00005, context)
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
report()
