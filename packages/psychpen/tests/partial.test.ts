import {
  cfa,
  latentModel,
  prepareCfa,
  type CfaPreparationOptions,
  type CfaRelease,
} from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { rows } from './datasets'
import reference from './precision/partial.json'

const items = ['a', 'b', 'c', 'd']
const options = {
  factors: { F: items },
  group: 'group',
  referenceGroup: 'R',
  release: [
    { group: 'A', item: 'd', parameter: 'loading' },
    { group: 'B', item: 'c', parameter: 'intercept' },
    { group: 'A', item: 'b', parameter: 'residual' },
  ],
} as const
const exact = ['R', 'A', 'B'].flatMap((group, g) =>
  Array.from({ length: 32 }, (_, code) => {
    const sign = (i: number) => (code & (1 << i) ? 1 : -1)
    const f = [0, 0.375, -0.25][g] + [1.5, 1, 0.75][g] * sign(0)
    return {
      group,
      a: f + 0.5 * sign(1),
      b: 1.25 * f + (g === 1 ? 1 : 0.75) * sign(2),
      c: 0.875 * f + (g === 2 ? 0.5 : 0) + sign(3),
      d: (g === 1 ? 1.125 : 0.75) * f + 0.75 * sign(4),
    }
  }),
)

for (const estimator of ['ML', 'MLR'] as const) {
  it(`${estimator} reproduces three-group partial invariance and joint delta-method uncertainty`, () => {
    const result = cfa(exact, { ...options, estimator })
    expect(result.groups.map((g) => g.name)).toEqual(['R', 'A', 'B'])
    expect(result.invariance.map((r) => [r.fit.df, r.difference.df])).toEqual([
      [11, 5],
      [16, 5],
      [23, 7],
    ])
    for (const step of result.invariance) {
      expect(step.fit.proper).toBe(true)
      expect(Math.abs(step.fit.chiSquare)).toBeLessThan(1e-12)
      expect(Math.abs(step.difference.chiSquare)).toBeLessThan(1e-12)
    }
    const pairs = result.pairwiseMeans
    expect(pairs.map((p) => [p.group, p.against])).toEqual([
      ['A', 'R'],
      ['B', 'R'],
      ['B', 'A'],
    ])
    for (const pair of pairs) {
      expect(pair).toMatchObject({ factor: 'F', level: 'partialScalar', referenceGroup: 'R' })
      expect(Math.abs(pair.referenceSD - 1.5)).toBeLessThan(1e-12)
    }
    const actual = pairs.flatMap((pair) =>
      [pair, pair.standardized].flatMap((p) => [p.estimate, p.se, p.z, p.p, ...p.ci]),
    )
    expect(actual).toHaveLength(reference[estimator].length)
    reference[estimator].forEach((target, i) => {
      expect(Math.abs(actual[i] - target) / Math.max(1, Math.abs(target))).toBeLessThanOrEqual(
        1e-12,
      )
    })
  })
}

const indicators = ['x4', 'x5', 'x6', 'x1']
const sample = rows('HS1939', ['school', ...indicators]).map(([school, ...values]) => ({
  school,
  ...Object.fromEntries(
    indicators.map((k, i) => [k, [2, 3, 4].filter((c) => Number(values[i]) > c).length]),
  ),
}))
const ordinal = {
  factors: { F: indicators },
  group: 'school',
  referenceGroup: 'Pasteur',
  estimator: 'WLSMV',
} as const
const term = { group: 'Grant-White', item: 'x6', parameter: 'threshold' } as const

const fitOrdinal = (...release: CfaRelease[]) => cfa(sample, { ...ordinal, release })

it('uses the number of shared thresholds to identify ordinal item scales and nested steps', () => {
  const first = fitOrdinal({ ...term, threshold: 1 })
  expect(first.invariance.map((r) => [r.fit.df, r.difference.df])).toEqual([
    [7, 3],
    [10, 3],
    [13, 3],
    [17, 4],
  ])
  for (const step of first.invariance) {
    expect(step.fit.proper).toBe(true)
    expect(step.difference.p).toBeGreaterThan(0)
  }
  expect(first.pairwiseMeans[0].referenceSD).toBe(1)
  expect(first.pairwiseMeans[0].standardized.estimate).toBe(first.means[0].estimate)
  expect(fitOrdinal(term).invariance.map((r) => r.fit.df)).toEqual([7, 9, 11, 15])
  expect(fitOrdinal({ ...term, parameter: 'loading' }).invariance.map((r) => r.fit.df)).toEqual([
    8, 10, 13, 17,
  ])
  const strict = fitOrdinal({ ...term, parameter: 'residual' })
  expect(strict.invariance.map((r) => r.fit.df)).toEqual([8, 11, 14, 17])
  expect(strict.pairwiseMeans[0].level).toBe('scalar')
  expect(
    fitOrdinal(...indicators.map((item) => ({ ...term, item, threshold: 1 }))).invariance.map(
      (r) => r.level,
    ),
  ).toEqual(['metric', 'scalar', 'strict'])
})

it('keeps binary thresholds and loadings in a joint step and fixes the reference SD', () => {
  // Conditional Bernoulli probabilities are multiples of 1/8. Enumerate the
  // joint counts in two identical groups with unequal item difficulties.
  const data = ['R', 'A'].flatMap((group) =>
    Array.from({ length: 16 }, (_pattern, code) => {
      const signs = items.map((_, i) => (code & (1 << i) ? 1 : 0))
      const count = [1, -1].reduce(
        (s, f) =>
          s +
          signs.reduce<number>(
            (v, x, i) => v * (x ? [3, 5, 2, 6][i] + f : 8 - [3, 5, 2, 6][i] - f),
            1,
          ),
        0,
      )
      return Array.from({ length: count }, () => ({
        group,
        ...Object.fromEntries(items.map((k, i) => [k, signs[i]])),
      }))
    }).flat(),
  )
  const fit = (...release: CfaRelease[]) => cfa(data, { ...options, estimator: 'WLSMV', release })
  const cut = { group: 'A', item: 'd', parameter: 'threshold' } as const
  const intercept = { ...cut, parameter: 'intercept' } as const
  const a = fit(cut),
    b = fit(intercept)
  expect(a.invariance.map((r) => [r.level, r.fit.df])).toEqual([
    ['scalar', 5],
    ['strict', 9],
  ])
  expect(Math.abs(a.means[0].estimate)).toBeLessThan(1e-12)
  expect(Math.abs(a.means[0].se - b.means[0].se)).toBeLessThan(1e-12)
  expect(() => fit(cut, intercept)).toThrow(RangeError)
  expect(() => fit({ ...cut, parameter: 'loading' })).toThrow(RangeError)
})

it.each(['listwise', 'fiml'] as const)(
  'preserves group labels and row order with %s',
  (missing) => {
    const data = Array.from({ length: 40 }, (_, i) => ({
      group: [10, '2', '10', 2][i % 4],
      a: i,
      b: i % 5 === 0 ? null : i * 2,
      c: 40 - i,
    }))
    const { groupLabels, input } = prepareCfa(data, {
      group: 'group',
      estimator: 'ML',
      missing,
      factors: [{ name: 'F', items: ['a', 'b', 'c'] }],
    })
    expect(groupLabels).toEqual(['2', '10'])
    for (const [g, label] of groupLabels.entries()) {
      const kept = data.filter(
        (r) => String(r.group) === label && (missing === 'fiml' || r.b !== null),
      )
      expect([...input.groups[g][0]]).toEqual(kept.map((r) => r.a))
      expect([...input.groups[g][1]]).toEqual(kept.map((r) => r.b ?? NaN))
    }
  },
)

it('checks indexed releases again after a prepared model is edited', () => {
  const { input } = prepareCfa(exact, {
    ...options,
    factors: [{ name: 'F', items }],
    estimator: 'ML',
    missing: 'listwise',
  })
  const indexed = { group: 1, item: 3, parameter: 'loading' } as const
  for (const release of [
    [indexed, indexed],
    [{ ...indexed, group: 0 }],
    [{ ...indexed, group: 3 }],
    [{ ...indexed, item: -1 }],
    [{ ...indexed, item: 0 }],
    [indexed, { ...indexed, item: 1 }, { ...indexed, item: 2 }],
  ])
    expect(() => latentModel({ ...input, release })).toThrow(RangeError)
})

it('rejects unknown, duplicated, inapplicable or underidentified releases', () => {
  const base: CfaPreparationOptions = {
    ...options,
    estimator: 'ML',
    missing: 'listwise',
    factors: [{ name: 'F', items }],
  }
  const [load] = options.release
  for (const release of [
    [load, load],
    [{ ...load, group: 'R' }],
    [{ ...load, item: 'absent' }],
    [{ ...load, item: 'a' }],
    [{ ...load, parameter: 'threshold' }],
    [{ ...load, threshold: 1 }],
    items.slice(1).map((item) => ({ ...load, item })),
  ] as const)
    expect(() => prepareCfa(exact, { ...base, release })).toThrow(RangeError)
  expect(() => prepareCfa(exact, { ...base, referenceGroup: 'missing' })).toThrow(RangeError)
  expect(() => prepareCfa(exact, { ...base, invariance: 'scalar' })).toThrow(RangeError)
  const metric: CfaPreparationOptions = {
    ...ordinal,
    missing: 'listwise',
    factors: [{ name: 'F', items: indicators }],
    invariance: 'metric',
  }
  for (const release of [
    [term, { ...term, threshold: 1 }],
    [{ ...term, threshold: 0 }],
    [{ ...term, threshold: 4 }],
    [term, { ...term, parameter: 'loading' }],
    indicators.slice(1).map((item) => ({ ...term, item })),
  ] as const)
    expect(() => prepareCfa(sample, { ...metric, release })).toThrow(RangeError)
})
