import { expect, it } from 'vite-plus/test'

import { aggregateTrials, type TrialData, type TrialMetric } from '../src/descriptive'

it('preserves trial order and keeps the rate denominator independent of RT exclusions', () => {
  const data: TrialData = {
    subject: [null, 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', 'A', '', 'A'],
    conditions: [[1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, undefined]],
    rt: [1, 9, null, null, 99, 901, 100, 101, 102, 900, 200, 300],
    practice: [true, false, false, false, false, false, false, false, false, false, false, false],
    outcome: [
      'error',
      'error',
      'omission',
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ],
  }
  const original = structuredClone(data)
  const result = aggregateTrials(data, { minRT: 100, maxRT: 900, trim: 'cell', sd: 1 })
  expect(data).toEqual(original)
  expect(result.reasons).toEqual([
    'practice',
    'error',
    'omission',
    'missingRT',
    'tooFast',
    'tooSlow',
    null,
    null,
    null,
    'outlier',
    'missingGroup',
    'missingGroup',
  ])
  const rates = { total: 9, accuracy: 7 / 9, errorRate: 1 / 9, omissionRate: 1 / 9 }
  expect(aggregateTrials(data).long[0]).toMatchObject(rates)
  expect(result.long).toEqual([
    { ...rates, subject: 'A', levels: [1], valid: 3, mean: 101, median: 101, sd: 1 },
  ])
  expect(result.wide).toEqual([{ subject: 'A', cells: result.long, differences: [] }])
})

it('pivots by typed factor and block combinations and pairs only within participants', () => {
  const metrics: TrialMetric[] = [
    'mean',
    'median',
    'sd',
    'valid',
    'accuracy',
    'errorRate',
    'omissionRate',
  ]
  const left = ['a,b', 'c', 1]
  const right = ['a', 'b,c', 1]
  const result = aggregateTrials(
    {
      subject: ['1', 1, '1', '1', '1', '1', 1, '1', '1'],
      conditions: [
        ['a', 'a,b', 'a,b', 'a', 'a', 'a,b', 'a,b', 'a,b', 'a,b'],
        ['b,c', 'c', 'c', 'b,c', 'b,c', 'c', 'c', 'c', 'c'],
        [1, 1, 1, 1, 1, 1, 2, 1, '1'],
      ],
      rt: [100, 110, 210, 100, 500, 230, null, 400, 600],
      outcome: [
        'correct',
        'correct',
        'correct',
        'correct',
        'error',
        'correct',
        'omission',
        'omission',
        'correct',
      ],
    },
    { contrasts: metrics.map((metric) => ({ left, right, metric })) },
  )
  expect(result.levels).toEqual([right, left, ['a,b', 'c', 2], ['a,b', 'c', '1']])
  const [first, second] = result.wide
  expect(result.long.map((row) => row.subject)).toEqual(['1', 1, '1', 1, '1'])
  expect(first.subject).toBe('1')
  expect(first.cells).toEqual([result.long[0], result.long[2], null, result.long[4]])
  expect(first.differences).toEqual([120, 120, Math.sqrt(200), 0, 0, -1 / 3, 1 / 3])
  expect(second.subject).toBe(1)
  expect(second.cells[0]).toBeNull()
  expect(second.cells[1]).toMatchObject({ mean: 110, sd: null })
  expect(second.cells[2]).toMatchObject({
    mean: null,
    median: null,
    sd: null,
    total: 1,
    valid: 0,
    omissionRate: 1,
  })
  expect(second.differences).toEqual(metrics.map(() => null))
})

it('applies a single SD cutoff within the requested population and never pools participants', () => {
  const data = {
    subject: [1, 1, 1, 1, 1, 1, 1, 1, 2, 2],
    conditions: [['x', 'x', 'x', 'x', 'y', 'y', 'y', 'y', 'y', 'y']],
    rt: [100, 100, 100, 180, 900, 900, 900, 900, 10000, 10010],
  }
  expect(aggregateTrials(data, { trim: 'subject', sd: 1.3 }).reasons.every((r) => r === null)).toBe(
    true,
  )
  expect(aggregateTrials(data, { trim: 'cell', sd: 1.3 }).reasons).toEqual([
    null,
    null,
    null,
    'outlier',
    null,
    null,
    null,
    null,
    null,
    null,
  ])
  const once = aggregateTrials(
    { subject: [1, 1, 1, 1, 1], rt: [100, 100, 100, 200, 900] },
    { trim: 'subject', sd: 1.2 },
  )
  expect(once.reasons).toEqual([null, null, null, null, 'outlier'])
  expect(once.long[0]).toMatchObject({
    levels: [],
    mean: 125,
    accuracy: null,
    errorRate: null,
    omissionRate: null,
  })
  const offset = 2 ** 53
  expect(
    aggregateTrials({ subject: [1, 1], rt: [offset, offset + 2] }, { trim: 'subject', sd: 1 })
      .long[0].valid,
  ).toBe(2)
})

const pairs = (a: number[]) =>
  a.reduce((s, x, i) => s + a.slice(i + 1).reduce((p, y) => p + (x - y) ** 2, 0), 0)

it('checks all five-trial sequences against exact integer comparisons and pairwise dispersion', () => {
  const values = [null, 100, 200, 300]
  for (let k = 0; k < 4 ** 5; k++) {
    const rt = Array.from({ length: 5 }, (_, j) => values[Math.floor(k / 4 ** j) % 4])
    const result = aggregateTrials({ subject: [0, 0, 0, 0, 0], rt }, { trim: 'cell', sd: 1 })
    const candidates = rt.filter((v) => v !== null)
    const n = candidates.length
    const total = candidates.reduce((s, v) => s + v, 0)
    const dispersion = pairs(candidates)
    const expected = rt.map((x) => {
      if (x === null) return 'missingRT'
      return (n * x - total) ** 2 * (n - 1) > n * dispersion ? 'outlier' : null
    })
    expect(result.reasons).toEqual(expected)
    const kept = rt
      .filter((x, i): x is number => x !== null && !expected[i])
      .toSorted((a, b) => a - b)
    const m = kept.length
    const cell = result.long[0]
    expect(cell.valid).toBe(m)
    expect(cell.mean).toBe(m ? kept.reduce((s, v) => s + v, 0) / m : null)
    expect(cell.median).toBe(
      m ? (kept[Math.floor((m - 1) / 2)] + kept[Math.floor(m / 2)]) / 2 : null,
    )
    if (m < 2) expect(cell.sd).toBeNull()
    else expect(cell.sd).toBeCloseTo(Math.sqrt(pairs(kept) / (m * (m - 1))), 12)
  }
})

it('keeps a complete audit when there are no groups to summarize', () => {
  const data = { subject: [' ', 'a'], practice: [false, true], rt: [undefined, 3] }
  expect(aggregateTrials(data)).toEqual({
    reasons: ['missingGroup', 'practice'],
    levels: [],
    long: [],
    wide: [],
  })
})

it('refuses mismatched columns, invalid labels, bounds and contrasts, and excessive pivots', () => {
  const data = { subject: [1, 1], conditions: [['x', 'y']], rt: [100, 200] }
  for (const override of [
    { subject: [], rt: [] },
    { rt: [1] },
    { practice: [false] },
    { conditions: [[1]] },
    { outcome: ['correct'] },
    { subject: [1, NaN] },
    { conditions: [[Infinity, 0]] },
    { rt: [NaN, 0] },
    { rt: [1, Infinity] },
    { practice: [true, 0] },
    { outcome: ['correct', 'unknown'] },
  ])
    // @ts-expect-error JavaScript callers may pass unrecognized outcomes or invalid practice flags.
    expect(() => aggregateTrials({ ...data, ...override })).toThrow()
  for (const override of [
    { minRT: -1 },
    { minRT: NaN },
    { maxRT: Infinity },
    { minRT: 2, maxRT: 1 },
    { sd: 0 },
    { sd: NaN },
    { trim: 'all' },
    { contrasts: [{ left: ['x'], right: ['x'], metric: 'mean' }] },
    { contrasts: [{ left: ['x'], right: ['z'], metric: 'mean' }] },
    { contrasts: [{ left: ['x'], right: ['y'], metric: 'accuracy' }] },
    { contrasts: [{ left: ['x'], right: ['y'], metric: 'unknown' }] },
  ])
    // @ts-expect-error Invalid trimming and contrast options from untyped input.
    expect(() => aggregateTrials(data, override)).toThrow()
  const ids = Array.from({ length: 1001 }, (_, i) => i)
  expect(() => aggregateTrials({ subject: ids, conditions: [ids], rt: ids })).toThrow(RangeError)
})
