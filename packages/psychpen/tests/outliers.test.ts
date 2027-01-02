import { expect, it } from 'vite-plus/test'

import { outliers } from '../src/outliers'

const x = [1, 2, 3, null, 4, 5, 6, 7, 8, 9, 10, 11, 36]
const y = [0, 1, 1, 9, 0, -2, 0, 3, 0, 0, -1, undefined, 2]

function check(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(1e-12)
}

it('matches column-specific scores and the R fences in outliersReference.R', () => {
  const result = outliers([x, y], { alpha: 0.05 })
  expect(result.flagged).toEqual([3, 5, 12])
  expect(result.columns[0]).toMatchObject({
    n: 12,
    z: { flagged: [] },
    mad: { flagged: [12] },
    iqr: { lower: -4.5, upper: 17.5, flagged: [12] },
  })
  expect(result.columns[1]).toMatchObject({
    n: 12,
    z: { flagged: [] },
    mad: { flagged: [3] },
    iqr: { lower: -1.875, upper: 3.125, flagged: [3, 5] },
  })
  for (const [j, values] of [x, y].entries()) {
    const { z, mad } = result.columns[j]
    if (!z || !mad) throw new Error('Expected valid scores')
    const observed = values.filter((v) => v != null)
    const center = observed.reduce((a, b) => a + b) / observed.length
    const sd = Math.sqrt(observed.reduce((s, v) => s + (v - center) ** 2, 0) / 11)
    for (const [i, v] of values.entries()) {
      if (v == null) {
        expect(z.scores[i]).toBeNaN()
        expect(mad.scores[i]).toBeNaN()
      } else {
        check(z.scores[i], (v - center) / sd)
        check(mad.scores[i], (j === 0 ? (v - 6.5) / 3 : v) * 0.6744897501960817)
      }
    }
  }
  expect(outliers([x, y], { methods: ['z'], z: 2.9 }).flagged).toEqual([12])
})

it('matches a direct two-dimensional covariance inverse and exact chi-square tails', () => {
  const result = outliers([x, y], { alpha: 0.05, methods: ['mahalanobis'] })
  const joint = result.mahalanobis
  if (!joint) throw new Error('Expected a multivariate check')
  expect(result.flagged).toEqual([12])
  expect(joint).toMatchObject({ n: 11, df: 2, flagged: [12] })
  check(joint.critical, 5.9914645471079808)
  // Center complete pairs in integer units so the scatter matrix and determinant are exact.
  const u = x.map((v, i) => (v == null || y[i] == null ? 0 : 11 * v - 91))
  const v = y.map((w, i) => (w == null || x[i] == null ? 0 : 11 * w - 4))
  const xx = u.reduce((s, a) => s + a * a, 0)
  const yy = v.reduce((s, b) => s + b * b, 0)
  const xy = u.reduce((s, a, i) => s + a * v[i], 0)
  for (const [i, a] of u.entries()) {
    const b = v[i]
    if (x[i] == null || y[i] == null) {
      expect(joint.squared[i]).toBeNaN()
      expect(joint.p[i]).toBeNaN()
      continue
    }
    const d2 = (10 * (yy * a * a - 2 * xy * a * b + xx * b * b)) / (xx * yy - xy * xy)
    check(joint.squared[i], d2)
    check(joint.p[i], Math.exp(-d2 / 2))
  }
  check(joint.squared[12], 8.335961853465621)
  check(joint.p[12], 0.01548349088723327)
})

it('keeps joint flags for unusual combinations without marginal outliers', () => {
  const u = Array.from({ length: 30 }, (_, i) => i)
  const v = u.with(0, 29)
  const result = outliers([u, v])
  expect(
    result.columns.every(
      (c) => !c.z?.flagged.length && !c.iqr?.flagged.length && !c.mad?.flagged.length,
    ),
  ).toBe(true)
  expect(result.flagged).toEqual([0])
  const joint = outliers([u.map((a) => a * 1e200), v.map((b) => b * 1e-200)]).mahalanobis
  if (!joint) throw new Error('Expected a multivariate check')
  check(joint.squared[0], (29 * 29) / 30)
  check(joint.p[0], Math.exp((-29 * 29) / 60))
  expect(joint.flagged).toEqual([0])
})

it('retains equality at the cutoff and leaves undefined scores unavailable', () => {
  expect(outliers([[0, 1, 2]], { methods: ['z'], z: 1 }).flagged).toEqual([])
  expect(outliers([[0, 1, 2, 3, 6]], { methods: ['iqr'] }).flagged).toEqual([])
  const shifted = [0, 1, 2, 3, 4, 9].map((n) => 2 ** 52 + n)
  expect(outliers([shifted]).columns[0].mad?.scores).toEqual(
    outliers([[0, 1, 2, 3, 4, 9]]).columns[0].mad?.scores,
  )
  const fixed = outliers([
    [1, 1, 1, 1, 8],
    [2, 2, 2, 2, 2],
  ])
  expect(fixed.columns[0].mad).toBeUndefined()
  expect(fixed.columns[0].iqr).toEqual({ lower: 1, upper: 1, flagged: [4] })
  expect(fixed.columns[1].z).toBeUndefined()
  expect(fixed.mahalanobis?.issue).toBe('singular')
  expect(fixed.flagged).toEqual([4])
  expect(outliers([x, x]).mahalanobis?.issue).toBe('singular')
  const few = outliers([
    [null, 1, undefined],
    [null, null, null],
  ])
  expect(few.columns).toEqual([{ n: 1 }, { n: 0 }])
  expect(few.mahalanobis).toMatchObject({
    issue: 'insufficient',
    n: 0,
    flagged: [],
    squared: [NaN, NaN, NaN],
  })
})

it('rejects invalid columns, selections and cutoffs', () => {
  for (const columns of [[], [[]], [[1], [1, 2]], [[NaN]], [[Infinity]]])
    expect(() => outliers(columns)).toThrow()
  for (const options of [
    { z: 0 },
    { iqr: -1 },
    { mad: Infinity },
    { alpha: 1 },
    { alpha: NaN },
    { methods: [] },
    { methods: ['iqr', 'iqr'] },
    { methods: ['mahalanobis'] },
  ] as const)
    expect(() => outliers([x], options)).toThrow()
  // @ts-expect-error JavaScript callers may supply unknown checks.
  expect(() => outliers([x], { methods: ['other'] })).toThrow()
})
