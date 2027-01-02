import { describe, expect, it } from 'vite-plus/test'

import {
  distributionDensity as density,
  distributionProbability as solve,
  type ProbabilityDistribution,
} from '../src/distributions'

function close(value: number, expected: number) {
  expect(Math.abs(value - expected) / Math.max(Math.abs(expected), 1)).toBeLessThan(1e-12)
}

describe('probabilities of intervals and their complements', () => {
  it('matches finite enumeration at every cutoff, including equal endpoints', () => {
    const d = { kind: 'binomial', trials: 4, prob: 0.5 } as const
    const masses = [1, 4, 6, 4, 1].map((n) => n / 16)
    for (let k = -1; k <= 5; k++) {
      const sum = (a: number, b: number) =>
        masses.reduce((s, v, i) => s + (i >= a && i <= b ? v : 0), 0)
      close(density(d, k), masses[k] ?? 0)
      close(solve(d, { region: 'left', value: k }).probability, sum(0, k))
      close(solve(d, { region: 'right', value: k }).probability, sum(k, 4))
      for (let j = k; j <= 5; j++) {
        close(solve(d, { region: 'inside', lower: k, upper: j }).probability, sum(k, j))
        close(solve(d, { region: 'outside', lower: k, upper: j }).probability, 1 - sum(k, j))
      }
    }
    expect(density(d, 1.5)).toBe(0)
    for (const p of [0, 1 / 16, 5 / 16, 11 / 16, 15 / 16, 1]) {
      const k = masses.findIndex((_, i) => masses.slice(0, i + 1).reduce((a, b) => a + b) >= p)
      expect(solve(d, { region: 'left', probability: p }).upper).toBe(k)
      expect(solve(d, { region: 'right', probability: 1 - p }).lower).toBe(k)
    }
  })

  it('reports the probability at the returned integer quantiles', () => {
    const d = { kind: 'poisson', lambda: 4 } as const
    const result = solve(d, { region: 'inside', probability: 0.95 })
    expect(result).toMatchObject({ lower: 1, upper: 8 })
    let term = Math.exp(-4),
      sum = 0
    for (let k = 1; k <= 8; k++) {
      term *= 4 / k
      sum += term
      close(density(d, k), term)
    }
    close(result.probability, sum)
    close(solve(d, { region: 'outside', probability: 0.05 }).probability, 1 - sum)
    expect(solve(d, { region: 'right', probability: 0 })).toEqual({
      lower: Infinity,
      upper: Infinity,
      probability: 0,
    })
    expect(solve(d, { region: 'left', probability: 1 })).toEqual({
      lower: -Infinity,
      upper: Infinity,
      probability: 1,
    })
    expect(solve({ kind: 'poisson', lambda: 0 }, { region: 'right', probability: 0 })).toEqual({
      lower: 0,
      upper: Infinity,
      probability: 1,
    })
    for (const prob of [0, 1]) {
      const binomial = { kind: 'binomial', trials: 7, prob } as const
      expect(solve(binomial, { region: 'inside', probability: 0.2 })).toEqual({
        lower: 7 * prob,
        upper: 7 * prob,
        probability: 1,
      })
      expect(
        solve({ ...binomial, trials: 0 }, { region: 'inside', lower: 0, upper: 0 }).probability,
      ).toBe(1)
    }
  })

  it('matches closed forms for Cauchy, exponential and F(2,2)', () => {
    const t = { kind: 't', df: 1 } as const
    const chi = { kind: 'chi', df: 2 } as const
    const f = { kind: 'f', df1: 2, df2: 2 } as const
    for (const x of [0, 0.3, 1, 4, 10]) {
      close(density(t, x), 1 / (Math.PI * (1 + x * x)))
      close(solve(t, { region: 'right', value: -x }).probability, 0.5 + Math.atan(x) / Math.PI)
      close(density(chi, x), Math.exp(-x / 2) / 2)
      close(solve(chi, { region: 'left', value: x }).probability, -Math.expm1(-x / 2))
      close(density(f, x), 1 / (1 + x) ** 2)
      close(solve(f, { region: 'left', value: x }).probability, x / (1 + x))
    }
    expect(density({ ...chi, df: 1 }, 0)).toBe(Infinity)
    expect(density({ ...f, df1: 1 }, 0)).toBe(Infinity)
    const result = solve(f, { region: 'outside', probability: 0.1 })
    close(result.lower, 1 / 19)
    close(result.upper, 19)
    close(result.probability, 0.1)
    close(
      solve(chi, { region: 'inside', lower: 1, upper: 5 }).probability,
      Math.exp(-0.5) - Math.exp(-2.5),
    )
  })

  // R quantiles at 0.025 and 0.975, including fractional degrees of freedom.
  it.each([
    [{ kind: 'normal', mean: 2.3, sd: 1.7 }, -1.0319387737180916, 5.631938773718091],
    [{ kind: 't', df: 4.25 }, -2.7132058471460603, 2.7132058471460603],
    [{ kind: 'f', df1: 5, df2: 30 }, 0.16059409788705326, 3.0264664092158862],
    [{ kind: 'chi', df: 5.5 }, 1.027781635081403, 13.648583914880964],
    [{ kind: 'binomial', trials: 100000, prob: 0.5 }, 49690, 50310],
    [{ kind: 'poisson', lambda: 100000 }, 99381, 100620],
  ] as const)('agrees with R for %j', (d, lower, upper) => {
    const result = solve(d, { region: 'inside', probability: 0.95 })
    if (d.kind === 'binomial' || d.kind === 'poisson') {
      expect(result).toMatchObject({ lower, upper })
      return
    }
    close(result.lower, lower)
    close(result.upper, upper)
    close(result.probability, 0.95)
    for (const p of [0, 1]) {
      for (const region of ['left', 'right', 'inside', 'outside'] as const)
        expect(solve(d, { region, probability: p }).probability).toBe(p)
    }
  })

  it('resolves tiny probabilities in either tail without subtracting from one', () => {
    const normal = { kind: 'normal', mean: 0, sd: 1 } as const
    const p = solve(normal, { region: 'inside', lower: 10, upper: 11 }).probability
    close(p / 7.619661958203076e-24, 1)
    const chi = solve({ kind: 'chi', df: 2 }, { region: 'left', probability: 1e-25 })
    close(chi.upper / 2e-25, 1)
    close(chi.probability / 1e-25, 1)
    const right = solve({ kind: 'poisson', lambda: 4 }, { region: 'right', value: 100 })
    close(right.probability / 3.2836734497727675e-100, 1)
  })

  it('rejects invalid parameters and ambiguous cutoffs', () => {
    for (const d of [
      { kind: 'normal', mean: 1, sd: 0 },
      { kind: 'normal', mean: Infinity, sd: 2 },
      { kind: 'chi', df: 0 },
      { kind: 't', df: NaN },
      { kind: 'f', df1: 1, df2: 100001 },
      { kind: 'poisson', lambda: -1 },
      { kind: 'binomial', trials: 2.5, prob: 0.3 },
      { kind: 'binomial', trials: 10, prob: 1.1 },
    ] satisfies ProbabilityDistribution[]) {
      expect(() => density(d, 1)).toThrow(RangeError)
      expect(() => solve(d, { region: 'left', value: 1 })).toThrow(RangeError)
    }
    expect(() =>
      solve({ kind: 'normal', mean: 1e20, sd: 1 }, { region: 'left', probability: 0.025 }),
    ).toThrow(RangeError)
    const d = { kind: 'poisson', lambda: 3 } as const
    const ambiguous = { region: 'left', probability: 0.5, value: 2 } as const
    expect(() => solve(d, ambiguous)).toThrow(RangeError)
    for (const value of [0.5, Infinity, NaN])
      expect(() => solve(d, { region: 'left', value })).toThrow(RangeError)
    for (const probability of [-1, 1.5, NaN])
      expect(() => solve(d, { region: 'inside', probability })).toThrow(RangeError)
    expect(() => solve(d, { region: 'outside', lower: 3, upper: 2 })).toThrow(RangeError)
  })
})
