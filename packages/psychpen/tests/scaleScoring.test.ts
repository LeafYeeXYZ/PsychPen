import { describe, expect, it } from 'vite-plus/test'

import { scaleScorer, type ScaleScoringRule } from '../src/reliability'

const scale: ScaleScoringRule = {
  name: 'total',
  items: ['a', 'b', 'c'],
  minimum: 2,
  aggregate: 'mean',
  lower: 1,
  upper: 5,
  reverse: ['b'],
  missing: [-99],
  itemMissing: [{ name: 'c', missingRange: [-9, -1] }],
  dimensions: [
    { name: 'first', items: ['a', 'b'], minimum: 1, aggregate: 'sum' },
    { name: 'second', items: ['b', 'c'], minimum: 2, aggregate: 'mean' },
  ],
}
const other: ScaleScoringRule = {
  name: 'other',
  items: ['b', 'd'],
  minimum: 2,
  aggregate: 'sum',
  lower: 0,
  upper: 6,
}
describe('scaleScorer', () => {
  it('scores every response pattern using independent cutoffs and directions', () => {
    const evaluate = scaleScorer([scale, other])
    const levels = [1, 2, 3, 4, 5, undefined]
    for (const a of levels)
      for (const b of levels)
        for (const c of levels) {
          const [total, extra] = evaluate({ a, b, c, d: 2 })
          const reversed = b === undefined ? undefined : 6 - b
          const answered = Number(!!a) + Number(!!b) + Number(!!c)
          const pair = (a ?? 0) + (reversed ?? 0)
          expect(total.score).toBe(answered >= 2 ? (pair + (c ?? 0)) / answered : undefined)
          expect(total.straight).toBe(answered === 3 && a === b && b === c)
          expect(total.dimensions[0].score).toBe(pair || undefined)
          expect(total.dimensions[1].score).toBe(b && c ? (6 - b + c) / 2 : undefined)
          expect(extra.score).toBe(b && b + 2)
        }
  })

  it('checks item codes before reversal and confines invalid responses to affected scores', () => {
    const evaluate = scaleScorer([scale])
    const [one] = evaluate({ a: 2, b: '-99', c: -1 })
    expect(one).toMatchObject({
      score: undefined,
      gaps: ['b', 'c'],
      values: [2, undefined, undefined],
    })
    expect(one.dimensions[0].score).toBe(2)
    for (const c of [0, -10, 6, '1', Infinity, NaN]) {
      const [two] = evaluate({ a: 5, b: 2, c })
      expect(two).toMatchObject({ score: undefined, invalid: ['c'] })
      expect(two.dimensions.map((part) => part.score)).toEqual([9, undefined])
    }
    expect(evaluate({ a: null, b: 5 })[0].gaps).toEqual(['a', 'c'])
  })

  it('preserves leading zeros in shared and item-specific missing codes', () => {
    const evaluate = scaleScorer([
      {
        ...scale,
        missing: ['001', -99],
        itemMissing: [{ name: 'b', missingValues: ['002'] }],
      },
    ])
    expect(evaluate({ a: 1, b: 2, c: '-99.0' })[0]).toMatchObject({ score: 2.5, gaps: ['c'] })
    expect(evaluate({ a: '001', b: '002', c: 1 })[0].gaps).toEqual(['a', 'b'])
  })

  it('preserves small residuals and finite means across the numeric range', () => {
    const evaluate = scaleScorer([{ ...scale, lower: -1e20, upper: 1e20, aggregate: 'sum' }])
    expect(evaluate({ a: 1e20, b: -1, c: -1e20 })[0].score).toBe(1)
    const huge = { ...other, upper: 1e308, reverse: ['d'] }
    const row = { b: 1e308, d: 0 }
    expect(() => scaleScorer([huge])(row)).toThrow()
    expect(scaleScorer([{ ...huge, aggregate: 'mean' }])(row)[0].score).toBe(1e308)
  })

  it('rejects ambiguous keys, thresholds, names and missing ranges before reading data', () => {
    expect(() => scaleScorer([])).toThrow()
    expect(() => scaleScorer([scale, { ...other, name: 'first' }])).toThrow()
    for (const change of [
      { name: ' ' },
      { minimum: 1.5 },
      { reverse: ['d'] },
      { reverse: ['a', 'a'] },
      { lower: 5 },
      { upper: Infinity },
      { itemMissing: [{ name: 'b', missingRange: [5, 1] as [number, number] }] },
      { dimensions: [{ ...other, items: ['a', 'a'] }] },
      { dimensions: [other] },
      { dimensions: [{ ...other, items: ['a'] }] },
    ])
      expect(() => scaleScorer([{ ...scale, ...change }])).toThrow()
  })
})
