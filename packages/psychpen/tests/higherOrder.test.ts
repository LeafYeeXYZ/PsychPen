import { fitSem, type SemModel } from 'psychpen'
import { expect, it } from 'vite-plus/test'

const variables = 'abcdefghi'.split('')
const factors = { A: variables.slice(0, 3), B: variables.slice(3, 6), C: variables.slice(6), G: [] }
const paths = [0.875, -0.625, 0.75]
const model: SemModel = {
  estimator: 'ML',
  scaling: 'variance',
  factors,
  terms: ['A', 'B', 'C'].map((lhs) => ({ lhs, op: '~', rhs: 'G' })),
}
const block = (i: number) => Math.floor(i / 3)
const load = (i: number) => [0.5, 0.75, 0.625][i % 3]
const covariance = variables.map((_, i) =>
  variables.map((_item, j) => {
    const common = paths[block(i)] * paths[block(j)] + Number(block(i) === block(j))
    return load(i) * load(j) * common + Number(i === j) * 0.5
  }),
)
const sample = { n: 512, covariance, variables, divisor: 'n' } as const

it('recovers a higher-order factor with signed paths and unit first-order disturbances', () => {
  const result = fitSem(sample, model)
  expect(result.fit.df).toBe(24)
  expect(result.diagnostics.proper && result.diagnostics.identified).toBe(true)
  for (const [i, path] of result.parameters.filter((p) => p.op === '~').entries())
    expect(Math.abs(path.estimate - paths[i])).toBeLessThan(1e-12)
  for (const r of result.diagnostics.residuals.flat()) expect(Math.abs(r)).toBeLessThan(1e-12)
})

it('requires scaling and at least three first-order factors without direct indicators', () => {
  expect(() => fitSem(sample, { ...model, scaling: 'marker' })).toThrow()
  expect(() => fitSem(sample, { ...model, terms: model.terms?.slice(1) })).toThrow()
  expect(() =>
    fitSem(sample, { ...model, terms: [...(model.terms ?? []), { lhs: 'G', op: '~~', rhs: 'G' }] }),
  ).toThrow()
})
