import { expect, it } from 'vite-plus/test'

import { dummyCode } from '../src/categorical.ts'

it('codes every binary and three-level pattern with each possible reference', () => {
  const values = [undefined, 'A', 'B', 'C']
  for (let i = 0; i < 256; i++) {
    const sample = Array.from({ length: 4 }, (_, j) => values[(i >> (2 * j)) & 3])
    const levels = [...new Set(sample.filter((value) => value !== undefined))]
    if (levels.length < 2) continue
    for (const base of levels) {
      const { reference, counts, columns } = dummyCode(sample, base)
      expect(reference).toBe(base)
      expect([...columns.keys()]).toEqual(levels.filter((label) => label !== base))
      for (const label of levels)
        expect(counts.get(label)).toBe(sample.filter((v) => v === label).length)
      for (const [row, value] of sample.entries()) {
        const indicators = [...columns.values()].map((column) => column[row])
        if (value === undefined) expect(indicators.every((x) => x === undefined)).toBe(true)
        else {
          expect(indicators.filter((x) => x === 1)).toHaveLength(value === base ? 0 : 1)
          if (value !== base) expect(columns.get(value)?.[row]).toBe(1)
          expect(indicators.every((x) => x === 0 || x === 1)).toBe(true)
        }
      }
    }
  }
})

it('keeps blank rows missing, aligns numeric and text codes and preserves leading zeros', () => {
  const input = Object.freeze([null, ' ', 0, '0', '01', 1, '__proto__', undefined])
  const result = dummyCode(input)
  expect(result.reference).toBe('0')
  expect([...result.counts]).toEqual([
    ['0', 2],
    ['01', 1],
    ['1', 1],
    ['__proto__', 1],
  ])
  expect(result.columns.get('01')).toEqual([undefined, undefined, 0, 0, 1, 0, 0, undefined])
  expect(dummyCode(input, 1).columns.get('0')).toEqual([
    undefined,
    undefined,
    1,
    1,
    0,
    0,
    0,
    undefined,
  ])
})

it('rejects unsupported labels, absent references and oversized output before allocation', () => {
  for (const values of [[], [undefined, null], [1, '1'], [1, 2, NaN], [1, Infinity]]) {
    expect(() => dummyCode(values)).toThrow(RangeError)
  }
  expect(() => dummyCode(['A', 'B'], 'C')).toThrow(RangeError)
  expect(() => dummyCode(['NaN', 'B'], NaN)).toThrow(RangeError)
  expect(() => dummyCode(Array.from({ length: 3000 }, (_, i) => i))).toThrow(RangeError)
})
