import { correlationTable, type CorrelationTableOptions } from 'psychpen/correlation'
import { expect, it } from 'vite-plus/test'

const data = [
  [1, 2, 3, 4, 5, 6, null, 8],
  [2, 1, 3, 4, 6, 5, 7, NaN],
  [8, 1, 5, 3, undefined, null, 3, 4],
]
const items = [
  [1, 2, 3, 4, 3, 6, 1, 3],
  [2, 1, NaN, 4, 3, 5, 6, 5],
]
const settings: CorrelationTableOptions = {
  diagonal: 'reliability',
  reliability: [items, 0.8, null],
}

function check(actual: number | undefined, expected: number) {
  expect(Math.abs(Number(actual) - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(
    1e-12,
  )
}

it('uses a common sample for M, SD and tests, restricting only α to complete items', () => {
  const { rows, pairs } = correlationTable(data, settings)
  expect(rows.map((row) => row.n)).toEqual([4, 4, 4])
  expect(rows[0].alphaN).toBe(3)
  check(rows[0].diagonal, 22 / 25)
  expect(rows[1].diagonal).toBe(0.8)
  expect(rows[2].diagonal).toBeUndefined()
  for (const [i, row] of rows.entries()) {
    check(row.mean, i === 2 ? 17 / 4 : 5 / 2)
    check(row.sd, Math.sqrt(i === 2 ? 107 / 12 : 5 / 3))
  }
  // Under the null, Pearson r is uniform on [-1,1] for four observations.
  for (const [i, pair] of pairs.entries()) {
    const r = [4 / 5, -11 / Math.sqrt(535), 3 / Math.sqrt(535)][i]
    expect(pair.n).toBe(4)
    check(pair.r, r)
    check(pair.p, 1 - Math.abs(r))
  }
  expect(correlationTable(data).pairs).toEqual(pairs)
  expect(correlationTable(data).rows.map((row) => row.diagonal)).toEqual([1, 1, 1])
})

it('matches correlationTableReference.R with pair-specific counts and reranked Spearman pairs', () => {
  const { rows, pairs } = correlationTable(data, { ...settings, missing: 'pairwise' })
  expect(rows.map((row) => row.n)).toEqual([7, 7, 6])
  expect(rows[0].alphaN).toBe(6)
  check(rows[0].diagonal, 256 / 297)
  for (const [i, row] of rows.entries()) {
    check(row.mean, i ? 4 : 29 / 7)
    check(row.sd, Math.sqrt([122 / 21, 14 / 3, 28 / 5][i]))
  }
  expect(pairs.map(({ i, j, n }) => [i, j, n])).toEqual([
    [0, 1, 6],
    [0, 2, 5],
    [1, 2, 5],
  ])
  for (const [i, pair] of pairs.entries()) {
    check(pair.r, [31 / 35, -0.23593105667630065, -0.12313295686933473][i])
    check(pair.p, [0.01884548104956266, 0.70241384714430455, 0.84361932615261226][i])
  }
  const ranks = correlationTable(data, {
    missing: 'pairwise',
    method: 'spearman',
    diagonal: 'blank',
  })
  expect(ranks.rows.every((row) => row.diagonal === undefined)).toBe(true)
  for (const [i, pair] of ranks.pairs.entries()) {
    check(pair.r, [31 / 35, -0.3, 1 / Math.sqrt(380)][i])
    check(pair.p, [24 / 720, 82 / 120, 0.934712848108233962][i])
  }
})

it('reports unavailable estimates separately for sparse or constant columns', () => {
  const cols = [
    [null, null, null],
    [1, null, null],
    [1, 1, 1],
  ]
  const { rows, pairs } = correlationTable(cols, { missing: 'pairwise' })
  expect(rows[0].mean).toBeUndefined()
  expect(rows[1].sd).toBeUndefined()
  expect(rows[2].sd).toBe(0)
  expect(pairs.every(({ r, p }) => r === undefined && p === undefined)).toBe(true)
  expect(() => correlationTable(cols)).toThrow()
})

it('rejects incompatible settings, nonfinite inputs and invalid reliability estimates', () => {
  for (const options of [
    { reliability: [1, null, null] },
    { diagonal: 'reliability' },
    ...[
      [1, null],
      [null, null, null],
      [1.1, null, null],
      [Infinity, null, null],
      [[items[0]], null, null],
      [[items[0], [2]], null, null],
      [[items[0], items[0].map((v) => -v)], null, null],
      [[items[0], items[0].map(() => Infinity)], null, null],
    ].map((reliability) => ({ diagonal: 'reliability' as const, reliability })),
  ] satisfies CorrelationTableOptions[])
    expect(() => correlationTable(data, options)).toThrow()
  expect(() => correlationTable([data[0], [1, 2]])).toThrow()
  expect(() =>
    correlationTable([
      [1, 2, 3],
      [2, 3, Infinity],
    ]),
  ).toThrow()
  // @ts-expect-error JavaScript callers may pass unsupported coefficients.
  expect(() => correlationTable(data, { method: 'kendall' })).toThrow()
})
