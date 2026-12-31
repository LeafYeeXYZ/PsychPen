import { expect, it } from 'vite-plus/test'

import { rotate } from '../src/core/factors/rotate.ts'
import { gram, multiply, transpose } from '../src/core/matrix.ts'

const a = [
  [0.05, 0.45],
  [0.1, 0.5],
  [0.1, 0.55],
  [0.75, -0.2],
  [0.8, -0.15],
  [0.9, -0.1],
]
const target = a.map((_, i) => (i < 3 ? [null, 0] : [0, null]))

it('retains the requested target order and preserves the common covariance', () => {
  const { load, phi, variance } = rotate(a, 'target', undefined, target)
  const model = multiply(multiply(load, phi), transpose(load))
  const expected = gram(a)
  expect(variance[0]).toBeLessThan(variance[1])
  expect(load[1][0]).toBeGreaterThan(0.5)
  expect(load[5][1]).toBeGreaterThan(0.9)
  expect(load[0][1]).not.toBe(0)
  expect(phi[0][1]).toBeCloseTo(-0.010031222818597613, 12)
  for (let i = 0; i < a.length; i++)
    for (let j = 0; j < a.length; j++) expect(model[i][j]).toBeCloseTo(expected[i][j], 13)
})

it('recovers three oblique factors with exact zero targets in arbitrary axes', () => {
  const truth = [0.45, 0.54, 0.6, 0.7, 0.8, 0.65, 0.9, 0.5, 0.42].map((x, i) =>
    [0, 1, 2].map((j) => (i % 3 === j ? x : 0)),
  )
  const axes = [
    [0, 0.6, 0.8],
    [0.8, 0, 0.6],
    [0, 1, 0],
  ]
  const extracted = multiply(truth, axes)
  const exact = truth.map((row) => row.map((x) => (x ? null : 0)))
  const { load, phi } = rotate(extracted, 'target', undefined, exact)
  load.flat().forEach((x, i) => expect(x).toBeCloseTo(truth.flat()[i], 12))
  phi.flat().forEach((x, i) => expect(x).toBeCloseTo(gram(axes).flat()[i], 12))
})

it('preserves a negative direction specified by nonzero targets', () => {
  const negative = a.map((_, i) => (i < 3 ? [-0.5, 0] : [0, 0.8]))
  const { load } = rotate(a, 'target', undefined, negative)
  expect(load[2][0]).toBeLessThan(-0.5)
  expect(load[4][1]).toBeGreaterThan(0.8)
})

it('rejects insufficient or indistinguishable constraints', () => {
  for (const pattern of [
    undefined,
    [],
    target.slice(1),
    a.map(() => [0, 0]),
    a.map(() => [null, 0]),
    a.map(() => [NaN, 0]),
    a.map(() => [0.5, -0.5]),
  ])
    expect(() => rotate(a, 'target', undefined, pattern)).toThrow()
  expect(() =>
    rotate(
      [
        [1, 0],
        [0, 0],
        [0, 0],
      ],
      'target',
      undefined,
      [
        [0, null],
        [null, 0],
        [null, 0],
      ],
    ),
  ).toThrow()
})
