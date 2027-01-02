import { missingData } from 'psychpen/missingData'
import { expect, it } from 'vite-plus/test'

const incomplete = [
  [1, 3],
  [2, 5],
  [4, 1],
  [6, 7],
  [5, null],
  [8, null],
  [null, 2],
  [null, 4],
] as const

it('counts missing cells, preserves case order and resolves ties by first appearance', () => {
  const data = [
    [1, ' ', 0],
    [undefined, 'a', 2],
    [null, 'b', '4'],
    ['3', 2, 1],
    [NaN, null, ''],
  ]
  const result = missingData(data, { mcar: false })
  expect(result).toEqual({
    missing: 6,
    rate: 6 / 15,
    mcar: null,
    reason: null,
    variables: [
      { missing: 3, rate: 3 / 5 },
      { missing: 2, rate: 2 / 5 },
      { missing: 1, rate: 1 / 5 },
    ],
    cases: [
      { missing: 1, rate: 1 / 3, pattern: 1 },
      { missing: 1, rate: 1 / 3, pattern: 0 },
      { missing: 1, rate: 1 / 3, pattern: 0 },
      { missing: 0, rate: 0, pattern: 2 },
      { missing: 3, rate: 1, pattern: 3 },
    ],
    patterns: [
      { missing: [0], count: 2, rate: 2 / 5 },
      { missing: [1], count: 1, rate: 1 / 5 },
      { missing: [], count: 1, rate: 1 / 5 },
      { missing: [0, 1, 2], count: 1, rate: 1 / 5 },
    ],
  })
  expect(missingData(data)).toEqual({ ...result, reason: expect.stringContaining('数值') })
})

// precision/missingData.py solves the observed likelihood equations and checks lavaan's FIML moments.
it.each([
  [1, 3.1434087155681323, 0.20769090092794928],
  [100, 314.3408715568132, 5.517559473639448e-69],
])(
  'matches Little’s statistic and probability for %i copies of nonmonotone data',
  (copies, statistic, p) => {
    const data = Array.from({ length: copies }, () => incomplete).flat()
    const result = missingData(data)
    expect(result.reason).toBeNull()
    expect(result.mcar?.df).toBe(2)
    if (!result.mcar) throw new Error()
    expect(Math.abs(result.mcar.statistic / statistic - 1)).toBeLessThan(1e-12)
    expect(Math.abs(Math.log(result.mcar.p) - Math.log(p))).toBeLessThan(1e-12)
  },
)

it('excludes empty rows only from estimation and preserves the test under affine rescaling', () => {
  const data = incomplete.map(([x, y]) => [
    x == null ? '' : String(1e14 - x),
    y == null ? undefined : y * 1e-200,
  ])
  const result = missingData([...data, [NaN, null]])
  expect(result.rate).toBe(6 / 18)
  expect(result.cases.at(-1)).toEqual({ missing: 2, rate: 1, pattern: 3 })
  expect(result.mcar).toMatchObject({
    statistic: expect.closeTo(3.1434087155681323, 12),
    df: 2,
    p: expect.closeTo(0.20769090092794928, 12),
  })
})

it('estimates from overlapping patterns with no complete cases', () => {
  const pairs = [
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]
  const rows = pairs.flatMap(([a, b]) => [
    [1 + a, b, null],
    [a - 1, null, b],
    [null, a, b],
  ])
  const { mcar } = missingData(rows)
  expect(mcar).toMatchObject({
    statistic: expect.closeTo(4, 12),
    df: 3,
    p: expect.closeTo(0.2614641299491106, 12),
  })
})

it('retains descriptive results when a test is not identifiable', () => {
  for (const rows of [
    [[1], [null]],
    [
      [null, null],
      [null, null],
    ],
    [
      [1, 2],
      [2, 3],
      [null, null],
    ],
    [
      [1, null],
      [2, null],
      [3, null],
    ],
    [
      [1, 1],
      [2, null],
    ],
    [
      [1, 1],
      [1, 2],
      [1, null],
    ],
    [
      [1, 1],
      [2, 2],
      [3, 3],
      [1, null],
      [2, null],
      [3, null],
    ],
    [
      [1, 2, null],
      [2, 3, null],
      [null, 1, 2],
      [null, 2, 1],
    ],
  ]) {
    const result = missingData(rows)
    expect(result.cases).toHaveLength(rows.length)
    expect(result.mcar).toBeNull()
    expect(result.reason).toBeTruthy()
  }
})

it('withholds the test if EM has not converged', () => {
  const rows = [...incomplete.slice(0, 4), ...Array.from({ length: 396 }, (_, i) => [i % 5, null])]
  const result = missingData(rows)
  expect(result.mcar).toBeNull()
  expect(result.reason).toContain('未收敛')
  expect(result.missing).toBe(396)
})

it('rejects invalid matrices and options', () => {
  for (const rows of [[], [[]], [[1, 2], [1]], [[1, Infinity]]])
    expect(() => missingData(rows)).toThrow(RangeError)
  // @ts-expect-error JavaScript callers can pass a nonboolean option.
  expect(() => missingData(incomplete, { mcar: 'yes' })).toThrow(RangeError)
})
