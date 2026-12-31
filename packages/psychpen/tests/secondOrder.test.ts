import { secondOrderInvariance } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { rows } from './datasets'
import { observations, settings, ordinalSettings, ordinalObservations } from './secondOrderFixture'

const data = observations()
const { A, B, C } = settings.factors

// Expected and sandwich information, independently evaluated in precision/secondOrder.py.
for (const [estimator, standardizedSE] of [
  ['ML', 0.020616637349867],
  ['MLR', 0.020606355339171],
] as const) {
  it(estimator + ' recovers partial invariance and contrasts on both marker scales', () => {
    const fit = secondOrderInvariance(data, { ...settings, estimator })
    expect(fit.referenceGroup).toBe('ref')
    expect(fit.n).toBe(16384)
    expect(fit.invariance.map((s) => s.fit.df)).toEqual([48, 53, 54, 59, 60, 68, 70])
    for (const step of fit.invariance) {
      expect(step.fit.chiSquare).toBeLessThan(1e-12)
      expect(step.fit.srmr).toBeLessThan(1e-12)
    }
    const [pair] = fit.pairwiseMeans
    expect(pair).toMatchObject({
      factor: 'G',
      group: 'alt',
      against: 'ref',
      level: 'partialScalar',
    })
    for (const [value, target] of [
      [pair.estimate, 1 / 16],
      [pair.se, 0.0154464726179715],
      [pair.referenceSD, 0.75],
      [pair.standardized.estimate, 1 / 12],
      [pair.standardized.se, standardizedSE],
    ])
      expect(Math.abs(value - target)).toBeLessThanOrEqual(1e-12)
  })
}

it('selects shared markers after a release and omits mean comparisons at metric invariance', () => {
  const result = secondOrderInvariance(data, {
    ...settings,
    estimator: 'ML',
    general: 'Higher',
    factors: { C, A: ['x2', 'x1', 'x3'], B },
    release: settings.release.filter((t) => t.parameter === 'loading'),
    invariance: 'metric',
  })
  expect(result.invariance.map((s) => s.fit.df)).toEqual([48, 53, 54])
  expect(result.markers).toEqual([
    { factor: 'A', item: 'x1' },
    { factor: 'C', item: 'x7' },
    { factor: 'B', item: 'x4' },
    { factor: 'Higher', item: 'A' },
  ])
  expect(result.pairwiseMeans).toEqual([])
})

const fields = ['school', ...A, ...B, ...C]
const schools = rows('HS1939', fields).map((row) =>
  Object.fromEntries(fields.map((key, i) => [key, i ? Number(row[i]) : row[i]])),
)
const options = { factors: { A, B, C }, group: 'school' }

it('checks successive corrected differences against lavaan on HS1939', () => {
  const result = secondOrderInvariance(
    [...schools, { ...schools[0], x2: null }, { ...schools[1], school: null }],
    options,
  )
  expect(result.n).toBe(301)
  expect(result.estimator).toBe('MLR')
  expect(result.invariance.map((s) => s.fit.df)).toEqual([48, 54, 56, 62, 64, 73, 76])
  const [first, metric] = result.invariance
  expect(metric.difference?.chiSquare).toBeCloseTo(6.56735, 3)
  expect(metric.difference?.chiSquare).not.toBeCloseTo(
    metric.fit.chiSquare - first.fit.chiSquare,
    1,
  )
  expect(result.pairwiseMeans[0].se).toBeCloseTo(0.262399, 5)
  expect(result.pairwiseMeans[0].level).toBe('scalar')
})

it('checks names, estimator, reference, requested level and anchors at each order', () => {
  const term = { item: 'x2', group: 'Pasteur', parameter: 'loading' }
  for (const invalid of [
    { group: 'x1' },
    { referenceGroup: 'unknown' },
    { general: 'A' },
    { estimator: 'WLS' },
    { missing: 'fiml' },
    { factors: { A, B } },
    { invariance: 'configural', release: [term] },
    { release: [term, term] },
    { release: [{ ...term, item: 'G' }] },
    { release: [{ ...term, group: 'Grant-White' }] },
    { release: [{ ...term, parameter: 'threshold' }] },
    { release: [term, { ...term, item: 'x3', parameter: 'intercept' }] },
    {
      release: [
        { ...term, item: 'A' },
        { ...term, item: 'B', parameter: 'intercept' },
      ],
    },
  ])
    // @ts-expect-error The JSON editor can also supply invalid estimators and release fields.
    expect(() => secondOrderInvariance(schools, { ...options, ...invalid })).toThrow()
})

it('recovers the second-order Theta scale and ordinal mean precision from exact margins', () => {
  const d = ordinalObservations()
  const result = secondOrderInvariance(d, ordinalSettings)
  expect(result.invariance.map((t) => t.fit.df)).toEqual([12, 18, 21, 23, 26, 28, 34, 37])
  expect(result.invariance[1].level).toBe('thresholds')
  expect(result.invariance[5].difference?.p).toBeCloseTo(1, 12)
  for (const t of result.invariance) expect(t.fit.srmr).toBeLessThan(1e-12)
  const [pair] = result.pairwiseMeans
  for (const [actual, expected] of [
    [pair.estimate, 0],
    [pair.referenceSD, 0.3697897353427191],
    [pair.se, 0.0138776098537524],
    [pair.standardized.se, 0.0375283803940385],
  ])
    expect(Math.abs(actual - expected)).toBeLessThan(1e-12)
  const partial = secondOrderInvariance(d, {
    ...ordinalSettings,
    release: [{ group: 'b', item: 'x2', parameter: 'threshold', threshold: 1 }],
  })
  expect(partial.invariance.map((t) => t.fit.df)).toEqual([12, 17, 20, 22, 25, 27, 33, 36])
  expect(partial.pairwiseMeans[0].level).toBe('partialScalar')
  expect(partial.invariance[4].difference?.chiSquare).toBeCloseTo(0.04580826, 6)
})

it('tests binary item constraints jointly before comparing higher-order loadings', () => {
  const items = [...A, ...B, ...C]
  const raw = rows('HS1939', ['sex', ...items])
  const cuts = items.map(
    (_, i) => raw.reduce((s, r) => s + Number(r[i + 1]), 0) / raw.length + ((i % 3) - 1) * 0.5,
  )
  const binary = raw.map(([site, ...values]) => ({
    site,
    ...Object.fromEntries(items.map((item, i) => [item, Number(Number(values[i]) > cuts[i])])),
  }))
  const fit = secondOrderInvariance(binary, { ...ordinalSettings, factors: settings.factors })
  expect(fit.invariance.map((t) => t.level)).toEqual([
    'configural',
    'firstJoint',
    'secondMetric',
    'secondScalar',
    'firstStrict',
    'secondStrict',
  ])
  expect(fit.invariance.map((t) => t.fit.df)).toEqual([48, 51, 53, 55, 64, 67])
  expect(fit.invariance[1].difference?.chiSquare).toBeCloseTo(5.633202, 5)
  expect(fit.pairwiseMeans[0].se).toBeCloseTo(0.1755065, 5)
  const mixed = secondOrderInvariance(ordinalObservations(1), ordinalSettings)
  expect(mixed.invariance.map((t) => t.fit.df)).toEqual([12, 22, 24, 26, 32, 35])
  expect(mixed.invariance[1].level).toBe('firstJoint')
})

it('rejects binary metric tests, inadequate anchors and unidentified binary response scales', () => {
  const mixed = ordinalObservations(1)
  expect(() => secondOrderInvariance(mixed, { ...ordinalSettings, invariance: 'metric' })).toThrow()
  const release = { group: 'b', item: 'x1', parameter: 'threshold' } as const
  for (const term of [
    release,
    { ...release, item: 'A' },
    { ...release, item: 'x2', threshold: 4 },
    { ...release, parameter: 'loading' as const },
  ]) {
    expect(() => secondOrderInvariance(mixed, { ...ordinalSettings, release: [term] })).toThrow()
  }
  // With all cuts and means equal to zero, the nonreference response scale is undetermined.
  expect(() => secondOrderInvariance(ordinalObservations(6), ordinalSettings)).toThrow()
})
