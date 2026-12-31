import { describe, expect, it } from 'vite-plus/test'

import { cochranQ, medianTest, twoSampleKS } from '../src/core/nonparam/omnibus'
import { alternatives } from '../src/core/ttest/inference'

describe('Mood median test', () => {
  it('counts pooled ties on the declared side and updates the denominators', () => {
    const groups = [
      [1, 2, 3, 4],
      [3, 3, 4, 5],
      [1, 1, 1, 5],
    ]
    const lower = medianTest(groups)
    expect(lower).toMatchObject({
      median: 3,
      equal: [1, 2, 0],
      above: [1, 2, 1],
      below: [3, 2, 3],
      n: 12,
      df: 2,
    })
    expect(lower.statistic).toBeCloseTo(0.75, 13)
    expect(lower.p).toBeCloseTo(Math.exp(-0.375), 13)
    expect(medianTest(groups, 'above')).toMatchObject({ above: [2, 4, 1], below: [2, 0, 3], n: 12 })
    const omitted = medianTest(groups, 'omit')
    expect(omitted).toMatchObject({ above: [1, 2, 1], below: [2, 0, 3], n: 9 })
    expect(omitted.expected[0]).toEqual([12 / 9, 8 / 9, 16 / 9])
  })

  it('uses uncorrected Pearson chi-square for two groups and rejects empty margins', () => {
    const fit = medianTest([
      [1, 2],
      [3, 4],
    ])
    expect(fit.median).toBe(2.5)
    expect(fit.statistic).toBe(4)
    expect(() =>
      medianTest([
        [1, 1],
        [1, 1],
      ]),
    ).toThrow()
    expect(() =>
      medianTest(
        [
          [1, 3],
          [2, 2],
        ],
        'omit',
      ),
    ).toThrow()
    expect(() => medianTest([[1], [NaN]])).toThrow()
    expect(() => medianTest([[1]])).toThrow()
  })
})

describe('Cochran Q', () => {
  it('is unaffected by rows where all outcomes agree and by exchanging 0 and 1', () => {
    const data = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
    ]
    const fit = cochranQ(data)
    expect(fit).toMatchObject({ n: 3, totals: [0, 1, 2], statistic: 3, df: 2 })
    expect(fit.p).toBeCloseTo(Math.exp(-1.5), 13)
    expect(cochranQ(data.map((c) => [...c, 1])).statistic).toBe(fit.statistic)
    expect(cochranQ(data.map((c) => c.map((v) => 1 - v))).statistic).toBe(fit.statistic)
    expect(
      cochranQ([
        [0, 0, 1, 0],
        [1, 1, 0, 1],
      ]).statistic,
    ).toBe(1)
  })
  it('requires matched binary observations and within-row variation', () => {
    expect(() => cochranQ([[0, 1], [0]])).toThrow()
    expect(() =>
      cochranQ([
        [0, 1],
        [0, 2],
      ]),
    ).toThrow()
    expect(() =>
      cochranQ([
        [0, 1],
        [0, 1],
        [0, 1],
      ]),
    ).toThrow()
  })
})

describe('two-sample Kolmogorov–Smirnov', () => {
  it('counts every label permutation, taking each tied jump together', () => {
    for (const pool of [
      [1, 2, 3, 4, 5, 6, 7],
      [1, 1, 1, 2, 2, 4, 5],
      [0, 0, 0, 0, 0, 0, 0],
    ]) {
      const splits = Array.from({ length: 2 ** pool.length }, (_value, mask) => {
        const x = pool.filter((_, i) => mask & (1 << i))
        const y = pool.filter((_, i) => !(mask & (1 << i)))
        return { x, y }
      }).filter(({ x }) => x.length === 3)
      for (const alternative of alternatives) {
        const scores = splits.map(({ x, y }) =>
          Math.max(
            0,
            ...pool.map((v) => {
              const d =
                x.filter((t) => t <= v).length * y.length -
                y.filter((t) => t <= v).length * x.length
              return alternative === 'two.sided' ? Math.abs(d) : alternative === 'less' ? -d : d
            }),
          ),
        )
        for (const [i, { x, y }] of splits.entries()) {
          const test = twoSampleKS(x, y, alternative)
          expect(test.statistic).toBe(scores[i] / (x.length * y.length))
          expect(test.p).toBeCloseTo(
            scores.filter((d) => d >= scores[i]).length / scores.length,
            13,
          )
          expect(test.exact).toBe(true)
          expect(test.tied).toBe(new Set(pool).size !== pool.length)
        }
      }
    }
  })

  it('retains tiny exact probabilities and uses the smaller sample CDF for less', () => {
    const x = Array.from({ length: 99 }, (_, i) => i)
    const y = x.map((i) => i + 99)
    let count = 1n
    for (let i = 1n; i <= 99n; i++) count = (count * (99n + i)) / i
    expect(twoSampleKS(x, y).p * Number(count)).toBeCloseTo(2, 13)
    expect(twoSampleKS(x, y, 'greater').p * Number(count)).toBeCloseTo(1, 13)
    expect(twoSampleKS(x, y, 'less').p).toBe(1)
    expect(twoSampleKS(y, x, 'less').p).toEqual(twoSampleKS(x, y, 'greater').p)
    expect(() => twoSampleKS([], y)).toThrow()
    expect(() => twoSampleKS([Infinity], y)).toThrow()
  })

  it('switches to the limiting distribution at a size product of 10,000', () => {
    // Direct alternating sums at 100 and 150 digits for sqrt(50) * shift / 100.
    const x = Array.from({ length: 100 }, (_, i) => i + 1)
    for (const [shift, expected] of [
      [6, 0.993764859699076],
      [10, 0.6993741991310156],
      [11, 0.5806177304235198],
      [12, 0.467557999120565],
      [13, 0.3667210855537613],
      [100, 7.440151952041672e-44],
    ]) {
      const y = x.map((v) => v + shift)
      const test = twoSampleKS(x, y)
      expect(test.exact).toBe(false)
      expect(test.p / expected).toBeCloseTo(1, 12)
      expect(twoSampleKS(x, y, 'greater').p / Math.exp(-(shift ** 2) / 100)).toBeCloseTo(1, 12)
    }
  })
})
