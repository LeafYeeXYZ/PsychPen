import { bootstrap, mean, median } from 'psychpen'
import { bootstrap as descriptiveBootstrap } from 'psychpen/descriptive'
import { expect, it } from 'vite-plus/test'

const values = [1, 2, 4, 8, 16, 32, 64, 128]
const options = { samples: 200, seed: 3, confidence: 0.9 }

// precision/bootstrap.py uses R indices and 100/150-digit arithmetic. Five draws tie the estimate.
it('matches independent estimates, standard errors, bias and interval limits', () => {
  expect(bootstrap).toBe(descriptiveBootstrap)
  for (const [method, low, high] of [
    ['percentile', 9.45625, 53.13125],
    ['basic', 10.61875, 54.29375],
    ['bca', 16, 73.59714551109094],
  ] as const) {
    const result = bootstrap(values, mean, { ...options, method })
    expect(result).toMatchObject({ ...options, method, estimate: 31.875 })
    expect(result.se).toBeCloseTo(13.70085959734024, 12)
    expect(result.bias).toBeCloseTo(-1.49625, 12)
    expect(result.ci[0]).toBeCloseTo(low, 12)
    expect(result.ci[1]).toBeCloseTo(high, 12)
  }
})

it('preserves small bias relative to a large baseline', () => {
  const shifted = bootstrap(values, (sample) => 2 ** 46 + mean(sample), options)
  expect(shifted.bias).toBeCloseTo(-1.49625, 12)
})

it('isolates the random stream when a statistic performs nested resampling', () => {
  let calls = 0
  const result = bootstrap(
    values,
    (sample) => {
      if (++calls === 3) bootstrap(sample, median, { samples: 100, seed: 9 })
      return mean(sample)
    },
    options,
  )
  expect(result).toEqual(bootstrap(values, mean, options))
  expect(calls).toBe(options.samples + 1)
})

it('resamples whole rows and preserves the input when a callback reorders its sample', () => {
  const rows = values.map((v, i) => ({ before: i, after: i + v }))
  const settings = { ...options, method: 'bca' } as const
  const result = bootstrap(
    rows,
    (sample) => {
      sample.reverse()
      return mean(sample.map((row) => row.after - row.before))
    },
    settings,
  )
  expect(result).toEqual(bootstrap(values, mean, settings))
  expect(rows.map((row) => row.before)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
})

it('uses reproducible defaults and accepts typed arrays', () => {
  const result = bootstrap(new Float64Array(values), median)
  expect(result).toMatchObject({
    method: 'percentile',
    seed: 2026,
    samples: 1000,
    confidence: 0.95,
  })
  expect(result).toEqual(bootstrap(values, median, { seed: 2026 }))
  expect(result.se).not.toBe(bootstrap(values, median, { seed: 0 }).se)
})

it('reports point intervals for constant estimates and rejects undefined BCa corrections', () => {
  for (const method of ['percentile', 'basic'] as const)
    expect(bootstrap([3, 3], mean, { method })).toMatchObject({ ci: [3, 3], se: 0, bias: 0 })
  expect(() => bootstrap([3, 3], mean, { method: 'bca' })).toThrow(/BCa/)
  expect(() => bootstrap([1, 2, 2, 2, 5], median, { method: 'bca' })).toThrow(/BCa/)
})

it('rejects nonfinite statistics on the original, resampled and leave-one-out data', () => {
  expect(() => bootstrap([NaN, 1], mean)).toThrow(RangeError)
  expect(() => bootstrap([1, 2], ([a, b]) => 1 / (a - b))).toThrow(RangeError)
  expect(() =>
    bootstrap(values, (x) => (x.length === 7 ? NaN : mean(x)), { method: 'bca' }),
  ).toThrow(RangeError)
})

it('rejects insufficient data and invalid settings', () => {
  for (const data of [[], [1]]) expect(() => bootstrap(data, mean)).toThrow(RangeError)
  for (const invalid of [
    { samples: 99 },
    { samples: 100001 },
    { samples: 100.5 },
    { confidence: NaN },
    { confidence: 0 },
    { confidence: 1 },
    { seed: -1 },
    { seed: 2147483648 },
    { seed: 1.5 },
  ])
    expect(() => bootstrap(values, mean, invalid)).toThrow(RangeError)
  // @ts-expect-error JavaScript callers can pass unsupported methods.
  expect(() => bootstrap(values, mean, { method: 'other' })).toThrow(RangeError)
})
