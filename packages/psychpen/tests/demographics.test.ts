import { expect, it } from 'vite-plus/test'

import { demographicDifferences } from '../src/demographics'

const groups = [
  [1, 1, 1, 1, 2, 2, 2, 3, 3, 3, 3, 3],
  [1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2],
]
const scores = [1, 2, 4, 5, 2, 3, 7, 4, 7, 9, 10, 15]

// precision/demographics.py checks these values against demographicsReference.R.
// Each row gives the statistic, applicable df, raw p, effect and Holm-adjusted p.
const reference = {
  standard: [
    [4.6125, 2, 9, 0.041791443869821, 0.5061728395061729, 0.041791443869821],
    [-3.1418935893984066, 10, 0.010476378574548894, -1.8397045098542604, 0.02095275714909779],
    [-0.5976143046671968, 5, 0.5761317257177402, -0.45643546458763845, 0.5761317257177402],
    [-2.7144835701531846, 7, 0.030003879224910244, -1.820930936000652, 0.09001163767473074],
    [-1.875, 6, 0.10991429023344981, -1.3693063937629153, 0.21982858046689963],
  ],
  welch: [
    [
      3.8532757565276565, 2, 5.047912038373569, 0.0963785633456362, 0.5061728395061729,
      0.0963785633456362,
    ],
    [
      -2.816784035113357, 5.495800072457022, 0.03354162415477906, -1.8397045098542604,
      0.06708324830955811,
    ],
    [
      -0.5619514869490164, 3.394984326018809, 0.609141425707607, -0.45643546458763845,
      0.609141425707607,
    ],
    [
      -2.9512162610277883, 5.783531329342068, 0.026713511287622123, -1.820930936000652,
      0.08014053386286636,
    ],
    [
      -2.106625221173716, 5.828478138870466, 0.08110475853639629, -1.3693063937629153,
      0.16220951707279258,
    ],
  ],
  rank: [
    [5.737102473498234, 2, 0.05678112943289857, 0.5215547703180212, 0.05678112943289857],
    [3, 0.020202020202020204, -0.8285714285714286, 0.04040404040404041],
    [4.5, 0.7428571428571429, -0.25, 0.7428571428571429],
    [1.5, 0.047619047619047616, -0.85, 0.14285714285714285],
    [1.5, 0.10714285714285714, -0.8, 0.21428571428571427],
  ],
}

for (const method of ['standard', 'welch', 'rank'] as const)
  it(`matches independent and R ${method} results for all planned tests`, () => {
    for (const values of [
      scores,
      scores.map((x) => x + 1e14),
      scores.map((x) => x * 1e-200),
      scores.map((x) => x * 1e200),
    ]) {
      const [multi, two] = demographicDifferences(groups, [values], { method, postHoc: true })
      expect(multi.test?.kind).toBe({ standard: 'F', welch: 'welchF', rank: 'H' }[method])
      expect(two.pairs).toEqual([])
      expect(multi.pairs.map(({ i, j }) => [i, j])).toEqual([
        [0, 1],
        [0, 2],
        [1, 2],
      ])
      const tests = [multi, two, ...multi.pairs]
      for (const [i, { test }] of tests.entries()) {
        if (!test) throw new Error('Expected a valid comparison')
        if (i > 0) expect(test.kind).toBe({ standard: 't', welch: 'welchT', rank: 'U' }[method])
        if (test.kind === 'U') expect(test.exact).toBe(true)
        const observed = [
          test.statistic,
          test.df,
          test.df2,
          test.p,
          test.effect,
          test.adjusted,
        ].filter((v) => v !== undefined)
        const expected = reference[method][i]
        expect(observed).toHaveLength(expected.length)
        for (const [j, value] of observed.entries()) {
          const target = expected[j]
          if (Number.isInteger(target) || (test.kind === 'U' && j === 0)) expect(value).toBe(target)
          else
            expect(Math.abs(value - target) / Math.max(1, Math.abs(target))).toBeLessThanOrEqual(
              1e-12,
            )
        }
      }
    }
  })

it('uses complete cases per combination and orders labels before computing signed effects', () => {
  const result = demographicDifferences(
    [
      [10, 10, 2, 2, null, 2],
      ['B', 'B', 'A', 'A', 'C', 'C'],
    ],
    [
      [8, 10, 1, 3, 5, undefined],
      [8, null, 1, 3, 5, 7],
    ],
    { correction: 'none' },
  )
  expect(result.map(({ group, outcome }) => [group, outcome])).toEqual([
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ])
  expect(result[0].groups).toEqual([
    { label: '2', n: 2, mean: 2, sd: Math.SQRT2 },
    { label: '10', n: 2, mean: 9, sd: Math.SQRT2 },
  ])
  expect(result[0].test?.kind).toBe('welchT')
  expect(result[0].test?.effect).toBeCloseTo(-7 / Math.SQRT2, 12)
  expect(result[0].test?.p).toBe(result[0].test?.adjusted)
  expect(result[1].groups[1].sd).toBeNaN()
  expect(result[1].reason).toBeTruthy()
  expect(result[2].groups.map((g) => g.n)).toEqual([2, 2, 1])
  expect(result[3].groups.map((g) => g.n)).toEqual([2, 1, 2])
  expect(result.every((r) => !r.pairs.length)).toBe(true)
})

it('keeps unavailable comparisons in each adjustment family without hiding valid tests', () => {
  const incomplete = scores.map((x, i) => (i < 3 ? null : x))
  const [ok, skipped, empty] = demographicDifferences(
    [groups[0]],
    [scores, incomplete, scores.map(() => undefined)],
    { postHoc: true, correction: 'bonferroni' },
  )
  expect(ok.test?.adjusted).toBeCloseTo(3 * reference.welch[0][3], 13)
  expect(skipped.test).toBeUndefined()
  expect(skipped.reason).toBeTruthy()
  expect(skipped.pairs.slice(0, 2).every((pair) => pair.reason)).toBe(true)
  expect(skipped.pairs[2].test?.adjusted).toBeCloseTo(3 * reference.welch[4][2], 13)
  expect(empty.groups).toEqual([])
  expect(empty.reason).toBeTruthy()
  const [first, second] = demographicDifferences(groups, [scores], { correction: 'BH' })
  expect(first.test?.adjusted).toBeCloseTo(reference.welch[0][3], 13)
  expect(second.test?.adjusted).toBeCloseTo(2 * reference.welch[1][2], 13)
})

it('keeps group summaries for constant responses and marks the large-sample U approximation', () => {
  for (const method of ['rank', 'standard', 'welch'] as const) {
    const rows = demographicDifferences(groups, [scores.map(() => 2)], { method })
    for (const row of rows) {
      expect(row.test).toBeUndefined()
      expect(row.reason).toBeTruthy()
      expect(row.groups[0].sd).toBe(0)
    }
  }
  const values = Array.from({ length: 52 }, (_, i) => i)
  const [row] = demographicDifferences([values.map((i) => (i < 50 ? 1 : 2))], [values], {
    method: 'rank',
  })
  expect(row.test).toMatchObject({ kind: 'U', statistic: 0, exact: false, effect: -1 })
})

it('rejects malformed inputs, invalid options and excessively large batches', () => {
  for (const settings of [{ method: 'auto' }, { correction: 'unknown' }, { postHoc: 'yes' }])
    expect(() =>
      Reflect.apply(demographicDifferences, null, [groups, [scores], settings]),
    ).toThrow()
  expect(() => demographicDifferences([], [scores])).toThrow()
  expect(() => demographicDifferences(groups, [])).toThrow()
  expect(() => demographicDifferences([[]], [[]])).toThrow()
  expect(() => demographicDifferences(groups, [[1]])).toThrow()
  expect(() => demographicDifferences([[1, '']], [[1, 2]])).toThrow()
  expect(() => demographicDifferences([[1, Infinity]], [[1, 2]])).toThrow()
  expect(() => demographicDifferences([[1, 2]], [[1, NaN]])).toThrow()
  expect(() =>
    demographicDifferences(
      groups,
      Array.from({ length: 501 }, () => scores),
    ),
  ).toThrow()
  const many = Array.from({ length: 61 }, (_, i) => i)
  expect(() => demographicDifferences([many], [many])).toThrow()
  const sixty = many.slice(1)
  expect(() =>
    demographicDifferences(
      [sixty],
      Array.from({ length: 6 }, () => sixty),
      { postHoc: true, method: 'rank' },
    ),
  ).toThrow()
})
