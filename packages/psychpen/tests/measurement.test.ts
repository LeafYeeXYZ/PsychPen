import { compareSem, fitSem, measurementModel, type MeasurementOptions } from 'psychpen'
import { expect, it } from 'vite-plus/test'

const variables = 'abcdefghi'.split('')
const factors = { A: ['a', 'b', 'c'], B: ['d', 'e', 'f'], C: ['g', 'h', 'i'] }
const methods = { U: ['a', 'd', 'g'], V: ['b', 'e', 'h'], W: ['c', 'f', 'i'] }
const primary = [11, 9, 12, 10, 12, 9, 11, 13, 10].map((x) => x / 16)
const secondary = [5, 7, 4, 8, 6, 5, 4, 7, 6].map((x) => x / 16)
const settings = { factors, estimator: 'ML' } as const
function population(kind: MeasurementOptions['kind']) {
  const covariance = primary.map((x, i) =>
    primary.map((y, j) => {
      const between = kind === 'bifactor' ? 0 : 0.25
      const first = x * y * (Math.floor(i / 3) === Math.floor(j / 3) ? 1 : between)
      const second =
        secondary[i] *
        secondary[j] *
        (kind === 'bifactor' || i % 3 === j % 3 ? 1 : kind === 'mtmm' ? 0.125 : 0)
      return first + second + (i === j ? 0.5 : 0)
    }),
  )
  return { variables, covariance, n: 512, divisor: 'n' } as const
}
for (const kind of ['bifactor', 'method', 'mtmm'] as const) {
  it('recovers the ' + kind + ' model without exchanging trait and method effects', () => {
    const model = measurementModel({
      ...settings,
      kind,
      methods: kind === 'bifactor' ? undefined : methods,
    })
    const result = fitSem(population(kind), model)
    expect(result.fit.df).toBe({ bifactor: 18, method: 15, mtmm: 12 }[kind])
    expect(result.diagnostics.proper && result.diagnostics.identified).toBe(true)
    for (const t of result.parameters.filter((p) => p.op === '=~')) {
      const expected = (Object.hasOwn(factors, t.lhs) ? primary : secondary)[
        variables.indexOf(t.rhs)
      ]
      expect(Math.abs(Math.abs(t.estimate) - expected)).toBeLessThan(1e-12)
    }
    for (const r of result.diagnostics.residuals.flat()) expect(Math.abs(r)).toBeLessThan(1e-12)
  })
}
it('expands custom general factors and compares a partially covered method factor on the same items', () => {
  const higher = measurementModel({ ...settings, kind: 'secondOrder', general: 'Higher' })
  expect(higher.factors?.Higher).toEqual([])
  expect(higher.terms?.map((t) => t.rhs)).toEqual(['Higher', 'Higher', 'Higher'])
  const data = population('method')
  const custom = measurementModel({ ...settings, kind: 'method', methods: { M: methods.U } })
  const ordinary = measurementModel({ ...settings, kind: 'cfa' })
  const pair = compareSem(data, [ordinary, custom])
  expect(pair.models[1].fit.df).toBe(pair.models[0].fit.df - 3)
  expect(pair.comparisons[0].reason).toBe('different-structure')
})
it('rejects incomplete designs, duplicate items, invalid names and unknown options', () => {
  const invalid = [
    { kind: 'mtmm', methods: { ...methods, U: ['a', 'd', 'h'] } },
    { kind: 'mtmm', methods: { U: methods.U } },
    { kind: 'mtmm', methods: factors },
    { kind: 'method', methods: { M: ['a', 'g', 'x'] } },
    { kind: 'method', methods: { A: methods.U } },
    { kind: 'secondOrder', general: 'A' },
    { kind: 'bifactor', factors: { ...factors, A: ['a', 'b'] } },
    { kind: 'cfa', factors: { ...factors, A: ['a', 'b', 'd'] } },
    { kind: 'cfa', methods },
    { kind: 'cfa', residuals: [['a', 'a']] },
    {
      kind: 'cfa',
      residuals: [
        ['a', 'b'],
        ['b', 'a'],
      ],
    },
    { kind: 'cfa', residuals: [['a', 'A']] },
    { kind: 'cfa', residual: ['a', 'b'] },
    { kind: 'unknown' },
  ] as const
  for (const option of invalid) {
    // @ts-expect-error The untyped JSON input also includes an unknown kind.
    expect(() => measurementModel({ ...settings, ...option })).toThrow()
  }
})
