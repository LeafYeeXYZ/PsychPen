import { expect, it } from 'vite-plus/test'

import { kendallW, phiCorrelation, pointBiserial } from '../src/associationShortcuts'

it('point-biserial r follows the 0/1 contrast and Pearson inference', () => {
  const x = [3, 5, 7, 4, 8, 9]
  const binary = [0, 0, 0, 1, 1, 1]
  const result = pointBiserial(x, binary)
  expect(result.counts).toEqual([3, 3])
  expect(result.means).toEqual([5, 7])
  expect(result.r).toBeCloseTo(0.46291004988627577, 13)
  expect(result.t).toBeCloseTo(1.044465935734187, 13)
  expect(result.p).toBeCloseTo(0.35523243051554465, 13)
  expect(result.ci?.[0]).toBeCloseTo(-0.55844944435072263, 13)
  expect(result.ci?.[1]).toBeCloseTo(0.92643016330269479, 13)
  expect(
    pointBiserial(
      x,
      binary.map((v) => 1 - v),
    ).r,
  ).toBeCloseTo(-result.r, 14)
  expect(pointBiserial([2, 3, 5], [1, 0, 0]).ci).toBeUndefined()
})

it('φ preserves 0/1 table order and distinguishes the two tests', () => {
  const x = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1]
  const y = [0, 0, 0, 1, 0, 0, 1, 1, 1, 1, 1]
  const result = phiCorrelation(x, y)
  expect(result.observed).toEqual([
    [3, 1],
    [2, 5],
  ])
  expect(result.phi).toBeCloseTo(13 / Math.sqrt(4 * 7 * 5 * 6), 14)
  expect(result.chiSquare).toBeCloseTo(2.21309523809523778, 13)
  expect(result.p).toBeCloseTo(0.13684386604292931, 13)
  expect(result.fisherP).toBeCloseTo(0.24242424242424249, 13)
  expect(
    phiCorrelation(
      y.map((v) => 1 - v),
      x,
    ).phi,
  ).toBeCloseTo(-result.phi, 14)
  expect(phiCorrelation([0, 1], [1, 0])).toMatchObject({ phi: -1, fisherP: 1 })
})

it('Kendall W ranks targets within each rater and adjusts for ties', () => {
  const result = kendallW([
    [1, 1, 3, 4],
    [2, 2, 4, 3],
    [4, 4, 1, 2],
  ])
  expect(result).toMatchObject({ targets: 4, raters: 3, constantRaters: 0, df: 3, statistic: 1 })
  expect(result.w).toBeCloseTo(1 / 9, 14)
  expect(result.p).toBeCloseTo(0.80125195690120077, 13)
  expect(result.meanRanks).toEqual([13 / 6, 13 / 6, 8 / 3, 3])
  expect(
    kendallW([
      [1, 1, 2],
      [4, 4, 8],
    ]).w,
  ).toBe(1)
  expect(
    kendallW([
      [1, 2],
      [2, 1],
    ]).w,
  ).toBe(0)
  expect(
    kendallW([
      [1, 2],
      [3, 3],
    ]),
  ).toMatchObject({ constantRaters: 1, w: 0.5 })
})

it('rejects invalid coding, insufficient pairs and degenerate rankings', () => {
  for (const binary of [
    [1, 1, 1],
    [0, 0, 2],
    [0, 1, NaN],
    [0, 1],
  ]) {
    expect(() => pointBiserial([2, 3, 4], binary)).toThrow()
    expect(() => phiCorrelation([0, 1, 1], binary)).toThrow()
  }
  expect(() => pointBiserial([2, 2, 2], [0, 1, 1])).toThrow()
  expect(() => pointBiserial([2, 4], [0, 1])).toThrow()
  expect(() => pointBiserial([2, 3, 4], [0, 1, 1], 1)).toThrow()
  for (const ratings of [
    [],
    [[1, 2]],
    [[1], [2]],
    [
      [1, 1],
      [2, 2],
    ],
    [
      [1, 2],
      [2, 3, 4],
    ],
    [
      [1, 2],
      [1, Infinity],
    ],
  ])
    expect(() => kendallW(ratings)).toThrow()
})
