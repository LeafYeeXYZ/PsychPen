import { describe, expect, it } from 'vite-plus/test'

import { binomialTest, signTest } from '../src/index'

describe('exact binomial inference', () => {
  it('uses probability ordering even for skewed distributions and equal masses', () => {
    for (let n = 1; n <= 24; n++) {
      for (const a of [1, 3, 5, 8, 9]) {
        const weights = [BigInt(10 - a) ** BigInt(n)]
        for (let k = 1; k <= n; k++)
          weights.push((weights[k - 1] * BigInt((n - k + 1) * a)) / BigInt(k * (10 - a)))
        for (const [x, w] of weights.entries()) {
          const sum = weights.reduce((acc, v) => (v <= w ? acc + v : acc), 0n)
          expect(binomialTest(x, n, a / 10).p).toBeCloseTo(Number(sum) / 10 ** n, 12)
        }
      }
    }
  })

  it('returns directional tails and inverts them for one-sided intervals', () => {
    const less = binomialTest(0, 10, 0.3, 'less', 0.1)
    const greater = binomialTest(10, 10, 0.7, 'greater', 0.1)
    expect(less.p).toBeCloseTo(0.7 ** 10, 13)
    expect(greater.p).toBeCloseTo(less.p, 13)
    expect(less.ci[0]).toBe(0)
    expect(greater.ci[1]).toBe(1)
    expect(less.ci[1]).toBeCloseTo(1 - 0.1 ** 0.1, 13)
    expect(greater.ci[0]).toBeCloseTo(0.1 ** 0.1, 13)
    const { ci } = binomialTest(2, 10, 0.3)
    expect(ci[0]).toBeCloseTo(0.02521072632683337, 13)
    expect(ci[1]).toBeCloseTo(0.5560954623076415, 13)
  })

  it('retains small tails and handles deterministic nulls', () => {
    expect(binomialTest(1000, 1000).p / 2 ** -999).toBeCloseTo(1, 11)
    expect(binomialTest(0, 6, 0).p).toBe(1)
    expect(binomialTest(0, 6, 1).p).toBe(0)
    expect(binomialTest(6, 6, 1).p).toBe(1)
    expect(binomialTest(1, 6, 0, 'less').p).toBe(1)
    expect(binomialTest(5, 6, 1, 'greater').p).toBe(1)
  })

  it('checks the sample, probability, direction and confidence level', () => {
    for (const [x, n, p] of [
      [0, 0, 0.5],
      [3, 2, 0.5],
      [0.5, 2, 0.5],
      [1, 2, NaN],
      [1, 2, 1.1],
      [-1, 2, 0.5],
      [1, 2.5, 0.5],
    ])
      expect(() => binomialTest(x, n, p)).toThrow()
    expect(() => binomialTest(1, 2, 0.5, 'two.sided', 0)).toThrow()
    expect(() => Reflect.apply(binomialTest, null, [1, 2, 0.5, 'invalid'])).toThrow()
  })
})

it('uses only the signs of nonzero differences, preserving column order', () => {
  const a = [4, 0, 2, 3, 50],
    b = [3, 1, 2, 1, 10]
  const test = signTest(a, b, 'greater')
  expect(test).toMatchObject({
    positive: 3,
    negative: 1,
    ties: 1,
    test: { n: 4, proportion: 0.75 },
  })
  expect(test.test?.p).toBeCloseTo(5 / 16, 13)
  expect(signTest(b, a, 'less').test?.p).toBeCloseTo(5 / 16, 13)
  expect(signTest([3, 1, 2, 4, 5], 2, 'greater')).toEqual(test)
  expect(signTest(a, a)).toEqual({ positive: 0, negative: 0, ties: a.length, test: null })
  expect(() => signTest([1], [])).toThrow()
  expect(() => signTest([1], NaN)).toThrow()
  expect(() => signTest([1, Infinity])).toThrow()
})
