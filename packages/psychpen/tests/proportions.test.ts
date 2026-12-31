import { expect, it } from 'vite-plus/test'

import { twoProportionTest } from '../src/categorical'

it('matches prop.test for unequal group sizes and both continuity settings', () => {
  const v = twoProportionTest([13, 7], [20, 25])
  expect(v.proportions).toEqual([0.65, 0.28])
  expect(v.difference).toBeCloseTo(0.37, 14)
  expect(v.correction).toBe(0.5)
  expect(v.chiSquare).toBeCloseTo(4.753125, 13)
  expect(v.p).toBeCloseTo(0.0292451382878787, 14)
  expect(v.ci[0]).toBeCloseTo(0.05173434534235183, 14)
  expect(v.ci[1]).toBeCloseTo(0.68826565465764822, 14)
  const one = twoProportionTest([13, 7], [20, 25], {
    correct: false,
    alternative: 'greater',
    alpha: 0.1,
  })
  expect(one.chiSquare).toBeCloseTo(6.1605, 13)
  expect(one.p).toBeCloseTo(0.0065317138302606, 14)
  expect(one.ci[0]).toBeCloseTo(0.19132119248188, 13)
  expect(one.ci[1]).toBe(1)
  const reversed = twoProportionTest([7, 13], [25, 20], {
    correct: false,
    alternative: 'less',
    alpha: 0.1,
  })
  expect(reversed.difference).toBe(-one.difference)
  expect(reversed.p).toBe(one.p)
  expect(reversed.ci).toEqual([-1, -one.ci[0]])
})

it('caps the correction at the observed discrepancy and preserves large counts', () => {
  const v = twoProportionTest([1, 1], [3, 4])
  expect(v.correction).toBeCloseTo(1 / 7, 14)
  expect(v.p).toBe(1)
  expect(v.minExpected).toBeCloseTo(6 / 7, 14)
  const n = 1_000_000_000
  const large = twoProportionTest([n - 1, n - 2], [n, n - 1], { correct: false })
  expect(large.difference).toBe(1 / (n * (n - 1)))
  expect(large.z).toBeGreaterThan(0)
  expect(twoProportionTest([0, 10], [10, 10]).ci[0]).toBe(-1)
})

it('rejects impossible counts, constant outcomes and invalid settings', () => {
  for (const [x, n] of [
    [-1, 3],
    [2.5, 5],
    [3, 2],
    [1, 2.5],
    [0, 0],
    [1, NaN],
  ])
    expect(() => twoProportionTest([x, 1], [n, 3])).toThrow()
  expect(() => twoProportionTest([0, 0], [3, 3])).toThrow()
  expect(() => twoProportionTest([3, 3], [3, 3])).toThrow()
  expect(() => twoProportionTest([1, 2], [3, 3], { alpha: 1 })).toThrow()
})
