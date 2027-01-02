import {
  correlationPermutationTest,
  independentPermutationTest,
  pairedPermutationTest,
  type PermutationOptions,
} from 'psychpen'
import { alternatives } from 'psychpen/tests'
import { expect, it } from 'vite-plus/test'

const x = Object.freeze([17, 22, 28, 11, 17])
const y = Object.freeze([12, 19, 11, 11, 17])
const second = Object.freeze(y.slice(0, 3))
const total = (values: number[]) => values.reduce((s, v) => s + v, 0)
const shift = (v: number) => v + 2 ** 48

// Base R enumeration and matched MT19937 draws in permutationReference.R.
const cases = [
  {
    run: (options: PermutationOptions) =>
      independentPermutationTest(x, second, { ...options, mu: 3 }),
    statistic: 5,
    arrangements: 56,
    exact: [39, 38, 20],
    random: [1383, 1334, 756],
  },
  {
    run: (options: PermutationOptions) => pairedPermutationTest(x, y, { ...options, mu: 3 }),
    statistic: 5,
    arrangements: 32,
    exact: [28, 20, 14],
    random: [1746, 1243, 878],
  },
  {
    run: (options: PermutationOptions) => correlationPermutationTest(x, y, options),
    statistic: 0.10499013139145201,
    arrangements: 120,
    exact: [106, 70, 54],
    random: [1746, 1166, 899],
  },
]

it('matches R for unequal groups, within-pair exchanges and tied correlations in all three tails', () => {
  for (const { run, statistic, arrangements, exact, random } of cases) {
    alternatives.forEach((alternative, i) => {
      const observed = run({ alternative })
      expect(observed.statistic).toBeCloseTo(statistic, 13)
      expect(observed).toMatchObject({
        alternative,
        method: 'exact',
        permutations: arrangements,
        extreme: exact[i],
        p: exact[i] / arrangements,
      })
      expect(observed).not.toHaveProperty('seed')
      expect(run({ method: 'exact', alternative, seed: 100 })).toEqual(observed)
      const options = { method: 'random', permutations: 1999, seed: 731, alternative } as const
      const sampled = run(options)
      expect(sampled).toMatchObject({
        ...options,
        extreme: random[i],
        p: (random[i] + 1) / 2000,
      })
      expect(run(options)).toEqual(sampled)
    })
  }
})

function orders(values: number[]): number[][] {
  if (!values.length) return [[]]
  return values.flatMap((v, i) => orders(values.toSpliced(i, 1)).map((rest) => [v, ...rest]))
}

it('agrees with exhaustive integer scores independent of the floating-point test statistics', () => {
  const a = [4, 4, 9, 3]
  const b = [4, 2, 7, 1]
  const all = [...a, ...b.slice(0, 2)]
  const contrast = (v: number[]) => total(v.slice(0, a.length)) - 2 * total(v.slice(a.length))
  const covariance = (v: number[]) =>
    a.length * total(a.map((value, i) => value * v[i])) - total(a) * total(v)
  const flips = a.reduce(
    (totals, value, i) => {
      const delta = value - b[i]
      return totals.flatMap((v) => [v + delta, v - delta])
    },
    [0],
  )
  const rows = [
    [independentPermutationTest(a, b.slice(0, 2)), orders(all).map(contrast)],
    [pairedPermutationTest(a, b), flips],
    [correlationPermutationTest(a, b), orders(b).map(covariance)],
  ] as const
  for (const [actual, scores] of rows) {
    const extreme = scores.filter((v) => Math.abs(v) >= Math.abs(scores[0])).length
    expect(actual.p).toBe(extreme / scores.length)
  }
})

it('preserves small differences after shifts, changes of scale and group reversal', () => {
  for (const test of [
    independentPermutationTest,
    pairedPermutationTest,
    correlationPermutationTest,
  ]) {
    const baseline = test(x, y, { alternative: 'greater' })
    const shifted = test(x.map(shift), y.map(shift), { alternative: 'greater' })
    expect(shifted).toEqual(baseline)
    for (const scale of [1e-280, 1e280]) {
      const r = test(
        x.map((v) => v * scale),
        y.map((v) => v * scale),
        { alternative: 'greater' },
      )
      expect(r.extreme).toBe(baseline.extreme)
      expect(test === correlationPermutationTest ? r.statistic : r.statistic / scale).toBeCloseTo(
        baseline.statistic,
        12,
      )
    }
  }
  const reversed = independentPermutationTest(second, x, { mu: -3, alternative: 'less' })
  expect(reversed.statistic).toBe(-5)
  expect(reversed.extreme).toBe(20)
})

it('counts zero differences, constant means and the observation in a random test', () => {
  expect(pairedPermutationTest(x, x)).toMatchObject({ permutations: 32, extreme: 32, p: 1 })
  expect(independentPermutationTest([1, 1], [1, 1])).toMatchObject({
    permutations: 6,
    extreme: 6,
    p: 1,
  })
  const increasing = Array.from({ length: 11 }, (_, i) => i)
  expect(correlationPermutationTest(increasing, increasing, { permutations: 10 })).toMatchObject({
    method: 'random',
    seed: 1,
    permutations: 10,
    extreme: 0,
    p: 1 / 11,
  })
})

it('retains the mean difference when large observations cancel', () => {
  for (const test of [independentPermutationTest, pairedPermutationTest]) {
    expect(test([1, 1, 1], [1e16, -1e16, 3]).statistic).toBe(0)
    expect(test([1e16, 1], [1e16, 0]).statistic).toBe(0.5)
    expect(test([1e308, 1e308], [-1e308, 1e308]).statistic).toBe(1e308)
    expect(() => test([1e308, 1e308], [-1e308, -1e308])).toThrow()
  }
})

it('limits exact enumeration and falls back to reproducible random draws only in automatic mode', () => {
  const a = Array.from({ length: 20 }, (_, i) => i)
  for (const test of [
    independentPermutationTest,
    pairedPermutationTest,
    correlationPermutationTest,
  ]) {
    const options = { seed: 0, permutations: 100 }
    expect(() => test(a, a, { method: 'exact' })).toThrow()
    expect(test(a, a, options)).toEqual(test(a, a, { ...options, method: 'random' }))
    expect(test(a, a)).toMatchObject({ method: 'random', permutations: 9999, seed: 1 })
  }
})

it('rejects invalid columns, infeasible workloads and invalid settings', () => {
  for (const test of [
    independentPermutationTest,
    pairedPermutationTest,
    correlationPermutationTest,
  ]) {
    expect(() => test([1], [1])).toThrow()
    expect(() => test([1, 2, NaN], [4, 5, 6])).toThrow()
    for (const options of [
      { seed: -1 },
      { seed: 2147483648 },
      { permutations: 0 },
      { permutations: 1.5 },
      { permutations: 1000001 },
    ])
      expect(() => test(x, y, options)).toThrow()
    // @ts-expect-error Check untyped callers.
    expect(() => test(x, y, { method: 'bad' })).toThrow()
    // @ts-expect-error Check untyped callers.
    expect(() => test(x, y, { alternative: 'bad' })).toThrow()
    const large = Array.from({ length: 101 }, (_, i) => i)
    expect(() => test(large, large, { permutations: 1_000_000 })).toThrow()
  }
  expect(() => independentPermutationTest(x, y, { mu: Infinity })).toThrow()
  expect(() => pairedPermutationTest(x, y, { mu: NaN })).toThrow()
  expect(() => pairedPermutationTest(x, second)).toThrow()
  expect(() => correlationPermutationTest(x, second)).toThrow()
  expect(() => correlationPermutationTest([1, 1, 1], second)).toThrow()
  expect(() => correlationPermutationTest(second, [1, 1, 1])).toThrow()
})
