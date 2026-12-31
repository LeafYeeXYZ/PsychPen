import { compareSem, fitSem, type SemModel, type SemMoments } from 'psychpen'
import { expect, it } from 'vite-plus/test'

it('recovers cross-loadings, correlated errors and anchored means from exact population moments', () => {
  const variables = 'abcdefgh'.split('')
  const A = [1, 0.75, 0.5, 0.625, 0, 0, 0, 0],
    B = [0, 0, 0, 0.25, 1, 0.625, 0.5, 0.875]
  const covariance = A.map((a, i) =>
    A.map((b, j) => a * b + B[i] * B[j] + (i === j ? 1 : i + j === 1 ? 0.125 : 0)),
  )
  const means = A.map((a, i) => 2 * a + 3 * B[i])
  const fit = fitSem(
    { n: 512, covariance, variables, divisor: 'n', means },
    {
      estimator: 'ML',
      factors: { A: variables.slice(0, 4), B: variables.slice(4) },
      orthogonal: true,
      terms: [
        { lhs: 'B', op: '=~', rhs: 'd', label: 'cross' },
        { lhs: 'a', op: '~~', rhs: 'b', label: 'resid' },
        { lhs: 'a', op: '~1', fixed: 0 },
        { lhs: 'e', op: '~1', fixed: 0 },
        { lhs: 'A', op: '~1', label: 'mu' },
        { lhs: 'B', op: '~1', label: 'nu' },
      ],
    },
  )
  expect(fit.fit.df).toBe(18)
  expect(fit.maxGradient).toBeLessThan(1e-12)
  for (const [key, value] of Object.entries({ cross: 0.25, resid: 0.125, mu: 2, nu: 3 })) {
    const param = fit.parameters.find((t) => t.label === key)
    expect(param?.estimate).toBeCloseTo(value, 12)
    if (key === 'mu' || key === 'nu') expect(param?.se).toBeCloseTo(0.0625, 12)
  }
  for (const value of fit.diagnostics.residuals.flat()) expect(Math.abs(value)).toBeLessThan(1e-12)
})

const model: SemModel = {
  estimator: 'ML',
  meanStructure: true,
  terms: [{ lhs: 'y', op: '~', rhs: 'x', label: 'b' }],
}
const sample: SemMoments = {
  variables: ['x', 'y'],
  n: 8,
  means: [10, 7],
  covariance: [
    [32 / 7, 16 / 7],
    [16 / 7, 16 / 7],
  ],
}
it('matches listwise ML on rows and reordered sufficient statistics with either divisor', () => {
  const rows = Array.from({ length: 8 }, (_, r) => {
    const u = r & 1 ? 1 : -1,
      v = r & 2 ? 1 : -1
    return { x: 10 + 2 * u, y: 7 + u + v }
  })
  const fromRows = fitSem([...rows, { x: null, y: 2 }], model)
  const moments = fitSem(sample, model)
  expect(moments).toStrictEqual(fromRows)
  expect(
    fitSem(
      {
        ...sample,
        divisor: 'n',
        covariance: [
          [4, 2],
          [2, 2],
        ],
      },
      model,
    ),
  ).toStrictEqual(moments)
  expect(moments.parameters.find((t) => t.op === '~1' && t.lhs === 'y')?.estimate).toBeCloseTo(
    2,
    12,
  )
  expect(moments.parameters.find((t) => t.label === 'b')?.estimate).toBeCloseTo(0.5, 12)
})

it('rejects incomplete, nonpositive, asymmetric and estimator-incompatible moments', () => {
  for (const overrides of [
    { n: 2 },
    { means: undefined },
    { means: [1] },
    { variables: ['x', 'x'] },
    {
      covariance: [
        [1, 2],
        [2, 1],
      ],
    },
    {
      covariance: [
        [1, 0],
        [0.1, 1],
      ],
    },
  ])
    expect(() => fitSem({ ...sample, ...overrides }, model)).toThrow()
  expect(() => fitSem(sample, { ...model, estimator: 'MLR' })).toThrow()
  expect(() => fitSem(sample, { estimator: 'WLSMV', factors: { F: ['x', 'y'] } })).toThrow()
  expect(() => compareSem(sample, [])).toThrow()
  expect(() =>
    compareSem(sample, [
      { ...model, name: 'A' },
      { ...model, name: 'A' },
    ]),
  ).toThrow()
})
it('allows all parameters to be fixed and excludes singular and underidentified solutions', () => {
  const fit = fitSem(sample, {
    estimator: 'ML',
    terms: [
      { lhs: 'x', op: '~~', rhs: 'x', fixed: 4 },
      { lhs: 'y', op: '~~', rhs: 'y', fixed: 2 },
    ],
  })
  expect(fit.fit.df).toBe(3)
  expect(fit.parameters.every((t) => t.fixed && Number.isNaN(t.se))).toBe(true)
  expect(
    fit.diagnostics.modifications?.find((t) => t.rhs === 'y' && t.lhs === 'x')?.mi,
  ).toBeCloseTo(4, 12)
  expect(() => fitSem(sample, { estimator: 'ML', factors: { F: ['x', 'y'] } })).toThrow()
  expect(() =>
    fitSem(sample, { ...model, terms: [...(model.terms ?? []), { lhs: 'x', op: '~~', rhs: 'y' }] }),
  ).toThrow()
})
