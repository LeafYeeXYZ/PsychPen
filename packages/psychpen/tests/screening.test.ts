import { expect, it } from 'vite-plus/test'

import { screenResponses } from '../src/screening'

it('checks every length-five pattern on three scores and a missing response against direct enumeration', () => {
  const patterns = Array.from({ length: 4 ** 5 }, (_, i) =>
    Array.from({ length: 5 }, (_item, j) => Math.floor(i / 4 ** j) % 4 || null),
  )
  const input = patterns[0].map((_, j) => patterns.map((x) => x[j]))
  const result = screenResponses(input, { minRun: 3, maxSD: 0.5, missingRate: 0.4 })
  let flagged = 0
  for (const [i, x] of patterns.entries()) {
    let longestRun = 0
    for (let j = 0; j < x.length; j++)
      for (let k = j; k < x.length; k++)
        if (x[j] !== null && x.slice(j, k + 1).every((v) => v === x[j]))
          longestRun = Math.max(longestRun, k - j + 1)
    const observed = x.filter((v) => v !== null)
    const n = observed.length
    const differences = observed.flatMap((a, j) => observed.slice(j + 1).map((b) => (a - b) ** 2))
    const variance = differences.reduce((s, v) => s + v, 0) / (n * (n - 1))
    const row = result.rows[i]
    expect(row.longestRun).toBe(longestRun)
    expect(row.missingRate).toBe((5 - n) / 5)
    if (n < 2) expect(row.sd).toBeUndefined()
    else expect(row.sd).toBeCloseTo(Math.sqrt(variance), 14)
    const flags = [longestRun >= 3 && 'run', variance <= 0.25 && 'sd', n <= 3 && 'missing'].filter(
      Boolean,
    )
    expect(row.flags).toEqual(flags)
    if (flags.length) flagged++
  }
  expect(result.flagged).toBe(flagged)
})

it('flags all complete matches including their first row, without merging partial or permuted patterns', () => {
  const items = [
    [1, 2, 1, null, 1, undefined, 2, 1, null],
    [2, 1, 2, 1, 2, 1, 1, 1, null],
  ]
  const input = structuredClone(items)
  const { rows, flagged } = screenResponses(items)
  expect(items).toEqual(input)
  expect(rows.map((r) => r.duplicateGroup)).toEqual([
    1,
    2,
    1,
    undefined,
    1,
    undefined,
    2,
    undefined,
    undefined,
  ])
  expect(rows.map((r) => r.flags)).toEqual([
    ['duplicate'],
    ['duplicate'],
    ['duplicate'],
    [],
    ['duplicate'],
    [],
    ['duplicate'],
    ['run'],
    ['missing'],
  ])
  expect(flagged).toBe(7)
  expect(screenResponses(items, { duplicates: false }).flagged).toBe(2)
})

it('checks multiple answers and elapsed-time boundaries without altering the item diagnostics', () => {
  const { rows, flagged } = screenResponses(
    [
      [1, 1, 1, 1, 1],
      [2, 3, 4, 5, 6],
    ],
    {
      attention: [
        { responses: ['yes', 'no', null, 'yes', 'yes'], expected: 'yes' },
        { responses: [1, '01', undefined, '1', '1'], expected: 1 },
      ],
      duration: [10, 20, 21, 9, undefined],
      minTime: 10,
      maxTime: 20,
    },
  )
  expect(rows.map((r) => r.failedChecks)).toEqual([[], [1, 2], [1, 2], [], []])
  expect(rows.map((r) => r.flags)).toEqual([
    [],
    ['attention'],
    ['attention', 'duration'],
    ['duration'],
    ['duration'],
  ])
  expect(rows.every((r) => r.longestRun === 1 && r.missingRate === 0)).toBe(true)
  expect(flagged).toBe(4)
})

it('rejects inconsistent columns, invalid cutoffs and nonfinite responses', () => {
  for (const items of [[], [[]], [[1]], [[], []], [[1], [1, 2]], [[Infinity], [1]], [[NaN], [1]]])
    expect(() => screenResponses(items)).toThrow()
  for (const options of [
    { minRun: 1 },
    { minRun: 2.5 },
    { minRun: 4 },
    { maxSD: -1 },
    { maxSD: NaN },
    { missingRate: 0 },
    { missingRate: 1.1 },
    { duration: [] },
    { duration: [NaN] },
    { minTime: 0 },
    { duration: [1], minTime: 2, maxTime: 1 },
    { duration: [1], minTime: -1 },
    { attention: [{ expected: '', responses: [1] }] },
    { attention: [{ expected: 1, responses: [] }] },
    { attention: [{ expected: 1, responses: [Infinity] }] },
  ])
    expect(() => screenResponses([[1], [2], [3]], options)).toThrow()
})
