import { expect, it } from 'vite-plus/test'

import { oneWayAnova, oneWayContrasts, type OneWayContrastOptions } from '../src/anova'
import { dunnett } from '../src/core/distribution/dunnett'

function check(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(1e-12)
}

const samples = [
  [1, 2, 4, 5],
  [2, 3, 7],
  [1, 4, 4, 5, 6],
  [3, 4, 6, 7],
]
const labels = samples.flatMap((g, i) => g.map(() => i))
const model = oneWayAnova(samples.flat(), labels)
const groups = [
  { n: 4, mean: 3, sd: Math.sqrt(10 / 3) },
  { n: 3, mean: 4, sd: Math.sqrt(7) },
  { n: 5, mean: 4, sd: Math.sqrt(3.5) },
  { n: 4, mean: 5, sd: Math.sqrt(10 / 3) },
]

it('matches the group means model in oneWayContrastsReference.R and direct pooled-variance formulas', () => {
  const coefficients = [
    [-2, 1, 1, 0],
    [0, 3, -5, 2],
  ]
  const custom = oneWayContrasts(model, { type: 'orthogonal', coefficients })
  expect(custom.df).toBe(12)
  expect(custom.mse).toBe(4)
  const [first, second] = custom.rows
  expect(first.estimate).toBe(2)
  check(first.se, 2 * Math.sqrt(1 + 1 / 3 + 1 / 5))
  check(first.t, 0.8075728530872486)
  check(first.p, 0.4350527235532451)
  check(first.lower, -3.39595361913889)
  check(first.upper, 7.395953619138892)
  expect(second.estimate).toBe(2)
  check(second.se, 6)
  const summary = oneWayContrasts(groups, { type: 'planned', coefficients })
  expect(summary).toEqual(custom)
  const offset = oneWayAnova(
    samples.flat().map((x) => x + 1e14),
    labels,
  )
  expect(oneWayContrasts(offset, { type: 'orthogonal', coefficients })).toEqual(custom)
  const unrelated = [{ ...groups[0], mean: 1e17 }, ...groups.slice(1)]
  const pair = oneWayContrasts(unrelated, { type: 'planned', coefficients: [[0, 0, -1, 1]] })
  expect(pair.rows[0].estimate).toBe(1)
})

it('matches poly on repeated scores for unequal sample sizes and unequally spaced, unsorted scores', () => {
  const scores = [1, 4, 2, 7]
  const { rows } = oneWayContrasts(groups, { type: 'polynomial', scores })
  const expected = [
    [1.2805123074049436, 0.9881424922107006, 1.2958781931744934, 0.2193885278692948],
    [-0.18661458772862782, 1.065257136491747, -0.17518266842427638, 0.863857258797006],
    [0.5222329678670933, 0.9697443170259059, 0.5385264535178939, 0.6000610301608157],
  ]
  expect(rows).toHaveLength(3)
  for (const [i, { estimate, se, t, p }] of rows.entries()) {
    for (const [j, value] of [estimate, se, t, p].entries()) check(value, expected[i][j])
  }
  const partial = oneWayContrasts(groups, { type: 'polynomial', scores, degree: 2 })
  expect(partial.rows).toEqual(rows.slice(0, 2))
  check(
    rows.reduce((s, row) => s + row.t ** 2, 0),
    model.f * model.dfB,
  )
})

it('generates unit-length orthogonal trends through degree k minus one', () => {
  const equal = Array.from({ length: 8 }, (_, i) => ({ n: 5, mean: i, sd: 1 }))
  const { rows } = oneWayContrasts(equal, { type: 'polynomial' })
  const coefficients = rows.map((row) => row.coefficients)
  expect(rows).toHaveLength(7)
  for (const [i, row] of rows.entries()) {
    check(Math.hypot(...row.coefficients), 1)
    if (i) check(row.estimate, 0)
    else check(row.estimate, Math.sqrt(42))
  }
  expect(oneWayContrasts(equal, { type: 'orthogonal', coefficients }).rows).toEqual(rows)
})

it('adjusts two-sided tests and intervals jointly for the selected control', () => {
  const { rows, critical } = oneWayContrasts(model, { type: 'dunnett', control: 3 })
  expect(rows.map((r) => r.estimate)).toEqual([-2, -1, -1])
  expect(rows[1].coefficients).toEqual([0, 1, 0, -1])
  check(critical, 2.6845665560570535)
  check(rows[0].lower, -2 - critical * Math.SQRT2)
  check(rows[0].upper, -2 + critical * Math.SQRT2)
  const pair = groups.slice(0, 2)
  expect(oneWayContrasts(pair, { type: 'dunnett', control: 1, confidence: 0.9 })).toEqual(
    oneWayContrasts(pair, { type: 'planned', coefficients: [[1, -1]], confidence: 0.9 }),
  )
})

// Independent polar integration and central-rectangle quadrature in precision/dunnett.py.
it('matches high-precision Dunnett probabilities and cutoffs at extreme group ratios and small df', () => {
  for (const [sizes, critical, p2, p20] of [
    [[10, 10, 10], 2.333411546928461, 0.09943648827912238, 2.031162075807606e-17],
    [[1, 1, 2], 17.136998043623194, 0.3918265520306073, 0.04285802127499213],
    [[2, 200000, 60000], 1.962592502844551, 0.04578487928852461, 6.764994426567407e-89],
  ] as [number[], number, number, number][]) {
    const df = sizes.reduce((s, n) => s + n - 1, 0)
    const d = dunnett(sizes, 0, df, 0.95)
    check(d.critical, critical)
    check(d.p(critical), 0.05)
    check(d.p(-2), p2)
    expect(Math.abs(Math.log(d.p(20)) - Math.log(p20))).toBeLessThan(1e-12)
  }
  const four = dunnett([4, 3, 5, 4], 0, 12, 0.95)
  check(four.p(2), 0.16170446107607042)
  check(four.p(2.5), 0.06924844980887886)
  const six = dunnett([2, 2, 2, 2, 2, 2], 0, 6, 0.95)
  check(six.p(2), 0.2740341979859541)
  check(six.p(2.5), 0.1477421478526769)
  check(six.critical, 3.388386644058784)
  check(dunnett([2, 2, 2], 0, 3, 1e-12).critical, 1.1663402261677483e-6)
  check(dunnett(Array(141).fill(2), 0, 141, 0.95).p(2), 0.8080758710222816)
})

it('rejects invalid specifications, including contrasts orthogonal only under equal group sizes', () => {
  const invalid: OneWayContrastOptions[] = [
    { type: 'planned', coefficients: [] },
    { type: 'planned', coefficients: [[1, -1]] },
    { type: 'planned', coefficients: [[1, -1, NaN, 0]] },
    { type: 'planned', coefficients: [[1, -1, 0, 1]] },
    { type: 'planned', coefficients: [[0, 0, 0, 0]] },
    {
      type: 'orthogonal',
      coefficients: [
        [1, -1, 0, 0],
        [1, 1, -2, 0],
      ],
    },
    { type: 'polynomial', scores: [1, 1, 2, 3] },
    { type: 'polynomial', scores: [1, 2, 3, Infinity] },
    { type: 'polynomial', degree: 0 },
    { type: 'polynomial', degree: 4 },
    { type: 'dunnett', control: 4 },
    { type: 'dunnett', control: 1.5 },
    { type: 'dunnett', control: 1, confidence: 1 },
  ]
  for (const option of invalid) expect(() => oneWayContrasts(model, option)).toThrow()
  for (const change of [{ n: 1 }, { n: 2.5 }, { sd: -1 }, { mean: Infinity }, { sd: 0 }]) {
    expect(() =>
      oneWayContrasts(
        groups.map((g) => ({ ...g, ...change })),
        { type: 'dunnett', control: 0 },
      ),
    ).toThrow()
  }
})
