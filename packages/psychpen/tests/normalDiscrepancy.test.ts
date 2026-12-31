import { fitSem, type SemModel } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

const model: SemModel = {
  estimator: 'ML',
  terms: [
    { lhs: 'x', op: '~~', rhs: 'x', fixed: 1 },
    { lhs: 'y', op: '~~', rhs: 'y', fixed: 1.25 },
    { lhs: 'x', op: '~~', rhs: 'y', fixed: 0.5 },
    { lhs: 'x', op: '~1', fixed: 0 },
    { lhs: 'y', op: '~1', fixed: 0 },
  ],
}
function discrepancy(u: number, m: number) {
  const cross = 0.5 + 2 * u + 1.5 * u * u
  return fitSem(
    {
      variables: ['x', 'y'],
      covariance: [
        [(1 + u) ** 2, cross],
        [cross, 1.25 - 0.5 * u + 3.25 * u * u],
      ],
      means: [m, 1.5 * m],
      divisor: 'n',
      n: 16384,
    },
    model,
  ).fit.chi
}

it('retains tiny departures from exact ML fit in both means and covariances', () => {
  expect(discrepancy(0, 0)).toBe(0)
  const m = 2 ** -34
  expect(discrepancy(0, m)).toBe(16384 * 2 * m * m)
  // The sample covariance has determinant (1-u²)², the model has determinant one.
  const u = 2 ** -25
  const exact = 16384 * (5 * u * u - 2 * Math.log1p(-u * u))
  expect(Math.abs(discrepancy(u, u) / exact - 1)).toBeLessThan(1e-12)
})
