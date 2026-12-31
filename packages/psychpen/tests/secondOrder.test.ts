import { secondOrderInvariance } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { rows } from './datasets'
import { observations, settings } from './secondOrderFixture'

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
    { estimator: 'WLSMV' },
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
