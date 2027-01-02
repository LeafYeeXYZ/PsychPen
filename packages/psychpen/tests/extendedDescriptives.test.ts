import { expect, it } from 'vite-plus/test'

import { centralize, extendedDescriptives, mean, standardize, std } from '../src/descriptive'
import { outliers } from '../src/outliers'

it('centers and standardizes near a large origin without rounding the center first', () => {
  const base = 1.7e15
  const x = [base + 6, ...Array<number>(10).fill(base)]
  const z = standardize(x)
  expect(z[0]).toBeCloseTo(10 / Math.sqrt(11), 14)
  expect(mean(z)).toBeCloseTo(0, 14)
  expect(std(z)).toBeCloseTo(1, 14)
  expect(z).toEqual(outliers([x], { methods: ['z'] }).columns[0].z?.scores)
  expect(standardize(x, false, true)[1]).toBeCloseTo(1 / Math.sqrt(10), 14)
  expect(centralize(x)[0]).toBeCloseTo(60 / 11, 14)
  expect(centralize([base, base + 0.25], 'median')).toEqual([-0.125, 0.125])
  expect(x[0]).toBe(base + 6)
})

it('preserves explicit centers, scales and small observations among mixed signs', () => {
  const x = [1e16, 1, -1e16]
  expect(centralize(x)[1]).toBeCloseTo(2 / 3, 14)
  expect(centralize([8, 9], 'median', true, 10)).toEqual([2, 1])
  expect(standardize([8, 9], true, false, 10, 2)).toEqual([-1, -0.5])
  expect(standardize([8, 8]).every(Number.isNaN)).toBe(true)
})

it('uses sample SD, a t interval, unscaled MAD and standardized moments', () => {
  const values = [6, 2, 3, 3, 1]
  const summary = extendedDescriptives(values, { percentiles: [0, 10, 100], scores: [3, 0, 2, 6] })
  expect(summary.se).toBeCloseTo(Math.sqrt(0.7), 13)
  expect(summary.ci[0]).toBeCloseTo(3 - Math.sqrt(0.7) * 2.7764451051977987, 12)
  expect(summary.ci[1]).toBeCloseTo(3 + Math.sqrt(0.7) * 2.7764451051977987, 12)
  expect(summary.cv).toBeCloseTo(Math.sqrt(3.5) / 3, 13)
  expect(summary.mad).toBe(1)
  expect(summary.iqr).toBe(1)
  expect(summary.skewness).toBeCloseTo(18 / 5 / (14 / 5) ** 1.5, 13)
  expect(summary.excess).toBeCloseTo(-0.5, 13)
  expect(summary.percentiles).toEqual([1, 1.4, 6])
  expect(summary.percentileRanks).toEqual([80, 0, 40, 100])
  expect(values).toEqual([6, 2, 3, 3, 1])
})

it('keeps defined quantities for constant and singleton samples', () => {
  const singleton = extendedDescriptives([4], { percentiles: [85], scores: [4] })
  expect(singleton.ci.every(Number.isNaN)).toBe(true)
  expect(singleton.se).toBeNaN()
  expect(singleton.percentiles).toEqual([4])
  expect(singleton.percentileRanks).toEqual([100])
  const constant = extendedDescriptives([4, 4])
  expect(constant.ci).toEqual([4, 4])
  expect(constant.mad).toBe(0)
  expect(constant.excess).toBeNaN()
  expect(constant.skewness).toBeNaN()
  expect(extendedDescriptives([1, -1]).cv).toBeNaN()
  expect(extendedDescriptives([1, -2]).cv).toBeNaN()
})

it('rejects invalid levels, scores and samples', () => {
  for (const options of [
    { percentiles: [-1] },
    { percentiles: [101] },
    { percentiles: [NaN] },
    { scores: [Infinity] },
    { alpha: 1 },
  ])
    expect(() => extendedDescriptives([1, 2], options)).toThrow()
  expect(() => extendedDescriptives([])).toThrow()
  expect(() => extendedDescriptives([1, NaN])).toThrow()
})
