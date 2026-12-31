import { longitudinalInvariance, type LongitudinalOptions } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

const waves = { Pre: { F: ['x1', 'x2', 'x3'] }, Post: { F: ['y1', 'y2', 'y3'] } }
// All sign patterns give exact cross-wave moments, including three residual covariances.
const rows = Array.from({ length: 256 }, (_, mask) => {
  const sign = (k: number) => (mask & (1 << k) ? 1 : -1)
  const a = 1.25 * sign(0),
    b = 0.375 + 0.625 * sign(0) + sign(1)
  const out: Record<string, number> = {}
  for (const [i, l] of [1, 0.75, 1.125].entries()) {
    out['x' + (i + 1)] = i + l * a + 0.625 * sign(i + 2)
    out['y' + (i + 1)] = i + l * b + 0.375 * sign(i + 2) + 0.5 * sign(i + 5)
  }
  return out
})
function check(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(1e-12)
}
for (const estimator of ['ML', 'MLR'] as const) {
  it(estimator + ' jointly estimates paired contrasts and reference-scaled uncertainty', () => {
    const result = longitudinalInvariance([...rows, { ...rows[0], x1: null }], { waves, estimator })
    expect(result.n).toBe(256)
    expect(result.steps.map((s) => s.fit.df)).toEqual([5, 7, 9, 12])
    expect(result.steps.slice(1).map((s) => s.difference?.df)).toEqual([2, 2, 3])
    for (const step of result.steps) {
      expect(step.proper).toBe(true)
      check(step.fit.srmr, 0)
      check(step.fit.chi, 0)
    }
    const [pair] = result.pairwiseMeans
    expect(pair).toMatchObject({ wave: 'Post', against: 'Pre', factor: 'F', level: 'scalar' })
    check(pair.estimate, 0.375)
    check(pair.referenceSD, 1.25)
    check(pair.standardized.estimate, 0.3)
    // Independent Fisher and fourth-cumulant calculations in precision/longitudinal.py.
    check(pair.se, 0.07694064368961576)
    check(pair.standardized.se, estimator === 'ML' ? 0.06294428493424421 : 0.061532119709005)
    const reversed = longitudinalInvariance(rows, { waves, estimator, reference: 'Post' })
      .pairwiseMeans[0]
    check(reversed.estimate, -pair.estimate)
    check(reversed.se, pair.se)
    check(reversed.standardized.estimate, -0.375 / Math.sqrt(1 + 0.625 ** 2))
  })
}
it('uses common anchors after an item intercept, loading and residual are released', () => {
  const changed = rows.map((row) => ({ ...row, y3: row.y3 + 1 }))
  const result = longitudinalInvariance(changed, {
    waves,
    estimator: 'ML',
    release: [
      { item: 'y3', parameter: 'intercept' },
      { item: 'y3', parameter: 'loading' },
      { item: 'y3', parameter: 'residual' },
    ],
  })
  expect(result.steps.map((s) => s.fit.df)).toEqual([5, 6, 7, 9])
  expect(result.pairwiseMeans[0].level).toBe('partialScalar')
  check(result.pairwiseMeans[0].estimate, 0.375)
  for (const step of result.steps) check(step.fit.srmr, 0)
})

function ordinal(binary: boolean) {
  let seed = 3721
  function uniform() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return (seed + 0.5) / 4294967296
  }
  const norm = () => Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform())
  const rank = (x: number) => (binary ? Number(x > 0) : x < -1 ? 1 : x < 0 ? 2 : x < 1 ? 3 : 4)
  return Array.from({ length: 2000 }, () => {
    const a = norm(),
      b = 0.2 + 0.6 * a + 0.8 * norm()
    const out: Record<string, number> = {}
    for (const [i, l] of [1, 0.75, 1.125].entries()) {
      const e = norm()
      out['x' + (i + 1)] = rank(l * a + e + 0.75 * (i - 1))
      out['y' + (i + 1)] = rank(l * b + 0.35 * e + norm() + 0.75 * (i - 1))
    }
    return out
  })
}
it('estimates a joint WLSMV model and adjusts successive tests after a threshold release', () => {
  const data = ordinal(false)
  const result = longitudinalInvariance(data, {
    waves,
    estimator: 'WLSMV',
    release: [{ item: 'y2', parameter: 'threshold', threshold: 2 }],
  })
  expect(result.steps.map((s) => s.level)).toEqual([
    'configural',
    'thresholds',
    'metric',
    'scalar',
    'strict',
  ])
  expect(result.steps.map((s) => s.fit.df)).toEqual([5, 7, 9, 11, 14])
  expect(result.steps.slice(1).every((s) => Number.isFinite(s.difference?.p))).toBe(true)
  expect(result.pairwiseMeans[0].level).toBe('partialScalar')
  check(result.pairwiseMeans[0].referenceSD, 1)
  expect(() =>
    longitudinalInvariance(
      data.map((row) => ({ ...row, y1: row.y1 + 1 })),
      { waves, estimator: 'WLSMV' },
    ),
  ).toThrow(/类别|categories/)
})
it('tests binary thresholds and loadings jointly', () => {
  const data = ordinal(true)
  const settings = { waves, estimator: 'WLSMV' } as const
  const result = longitudinalInvariance(data, settings)
  expect(result.steps.map((s) => s.level)).toEqual(['configural', 'scalar', 'strict'])
  expect(result.steps.map((s) => s.fit.df)).toEqual([5, 6, 9])
  expect(result.steps.slice(1).every((s) => Number.isFinite(s.difference?.p))).toBe(true)
  expect(() => longitudinalInvariance(data, { ...settings, invariance: 'metric' })).toThrow(
    /二分类|binary/,
  )
})
it('rejects incompatible waves, releases and underidentified contrasts', () => {
  const cases: LongitudinalOptions[] = [
    { waves: { Pre: waves.Pre } },
    { waves, reference: 'missing' },
    { waves: { ...waves, Post: waves.Pre } },
    { waves: { ...waves, Post: { G: waves.Post.F } } },
    { waves: { ...waves, Post: { F: ['y1', 'y2'] } } },
    { waves, release: [{ item: 'x3', parameter: 'intercept' }] },
    { waves, release: [{ item: 'y1', parameter: 'loading' }] },
    { waves, release: [{ item: 'y2', parameter: 'threshold' }] },
    {
      waves,
      release: [
        { item: 'y2', parameter: 'loading' },
        { item: 'y3', parameter: 'intercept' },
      ],
    },
    {
      waves,
      release: [
        { item: 'y3', parameter: 'intercept' },
        { item: 'y3', parameter: 'intercept' },
      ],
    },
    { waves, invariance: 'metric', release: [{ item: 'y3', parameter: 'residual' }] },
  ]
  for (const options of cases) expect(() => longitudinalInvariance(rows, options)).toThrow()
})

it('preserves nonreference paired uncertainties across three waves', () => {
  // The third wave adds independent latent and item disturbances to the shared signs.
  const data = Array.from({ length: 4096 }, (_, mask) => {
    const sign = (bit: number) => (mask & (1 << bit) ? 1 : -1)
    const latent = 0.5 * sign(0) + 0.25 * sign(1) + sign(8) + 0.875
    return {
      ...rows[mask % 256],
      ...Object.fromEntries(
        [1, 0.75, 1.125].map((l, i) => [
          'z' + (i + 1),
          i + l * latent + 0.375 * sign(i + 2) + 0.5 * sign(i + 9),
        ]),
      ),
    }
  })
  const options = {
    waves: { ...waves, Follow: { F: ['z1', 'z2', 'z3'] } },
    estimator: 'ML',
    invariance: 'scalar',
  } as const
  const means = longitudinalInvariance(data, options).pairwiseMeans
  expect(means).toHaveLength(3)
  expect(means[2]).toMatchObject({ wave: 'Follow', against: 'Post' })
  check(means[2].estimate, 0.5)
  const comparison = longitudinalInvariance(data, { ...options, reference: 'Post' })
    .pairwiseMeans[1]
  check(comparison.se, means[2].se)
  check(comparison.estimate, means[2].estimate)
})
