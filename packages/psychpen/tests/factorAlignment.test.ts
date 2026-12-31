import { expect, it } from 'vite-plus/test'

import { procrustes, tuckerCongruence } from '../src/core/factors/alignment.ts'
import { identity, multiply } from '../src/core/matrix.ts'

it('assigns all factors jointly, then restores direction without centering or scaling', () => {
  const reference = identity(3)
  const candidate = [
    [0.8, -0.75, 0],
    [0.6, 0, 0],
    [0, Math.sqrt(1 - 0.75 ** 2), 1],
  ]
  const fit = tuckerCongruence(reference, candidate)
  expect(fit.order).toEqual([1, 0, 2])
  expect(fit.signs).toEqual([-1, 1, 1])
  fit.coefficients.forEach((x, i) => expect(x).toBeCloseTo([0.75, 0.6, 1][i], 14))
  expect(fit.aligned[0]).toEqual([0.75, 0.8, 0])
  expect(fit.matrix[0]).toEqual([0.8, -0.75, 0])
  expect(tuckerCongruence(reference, reference).order).toEqual([0, 1, 2])
  const scaled = candidate.map((row) => row.map((x, j) => x * [1e200, 1e-200, 1][j]))
  tuckerCongruence(reference, scaled).coefficients.forEach((x, i) =>
    expect(x).toBeCloseTo(fit.coefficients[i], 14),
  )
})

it('rejects incompatible or degenerate loadings', () => {
  for (const bad of [
    [],
    [[]],
    [[1, 2]],
    [[1], [1, 0]],
    [
      [1, 0],
      [2, 0],
    ],
    [
      [1, NaN],
      [0, 1],
    ],
  ])
    expect(() => tuckerCongruence(identity(2), bad)).toThrow()
})

it('aligns rotated and reflected axes even when the loading norms differ', () => {
  const reference = [
    [0.8, 0.1],
    [0.7, -0.1],
    [-0.2, 0.5],
    [0.1, 0.6],
  ]
  const candidate = multiply(reference, [
    [0.8, 0.6],
    [0.6, -0.8],
  ])
  const actual = procrustes(reference, candidate)
  actual.flat().forEach((x, i) => expect(x).toBeCloseTo(reference.flat()[i], 14))
  expect(() =>
    procrustes(identity(2), [
      [1, 1],
      [1, 1],
    ]),
  ).toThrow()
})
