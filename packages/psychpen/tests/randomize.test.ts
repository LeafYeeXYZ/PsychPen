import { deepStrictEqual, ok } from 'node:assert/strict'

import { randomizeRows } from 'psychpen/sheet'
import { expect, it } from 'vite-plus/test'

const sample = (size: number, replacement = false) => ({
  kind: 'sample' as const,
  size,
  replacement,
})
const equal = (groups: number) => ({ kind: 'equal' as const, groups })
const ratios = (...values: number[]) => ({ kind: 'ratios' as const, values })
const counts = (...values: number[]) => ({ kind: 'counts' as const, values })

it('reproduces saved plans from the seed and original row order', () => {
  const rows = [1, 2, 2, 1, 2, undefined, 3, 1, 1, 3, 1, 3]
  expect(randomizeRows(rows, sample(14, true), 2026).draws).toEqual([
    0, 1, 9, 8, 4, 3, 8, 3, 1, 6, 6, 2, 3, 9,
  ])
  expect(randomizeRows(rows, sample(6), 2026).draws).toEqual([10, 2, 8, 11, 1, 0])
  expect(randomizeRows(rows, equal(3), 2026).values).toEqual([
    2,
    3,
    2,
    1,
    1,
    undefined,
    3,
    2,
    3,
    2,
    1,
    1,
  ])
  expect(randomizeRows(rows, ratios(1, 2, 3), 2026).values).toEqual([
    3,
    3,
    2,
    2,
    1,
    undefined,
    3,
    3,
    1,
    2,
    2,
    3,
  ])
  expect(randomizeRows(rows, counts(2, 3, 6), 2026).values).toEqual([
    3,
    3,
    3,
    2,
    2,
    undefined,
    3,
    3,
    3,
    2,
    1,
    1,
  ])
})

it('keeps source positions, blank rows and the full draw sequence in separate outputs', () => {
  const rows = Object.freeze([1, undefined, '1', '', ' ', 1, '1', 1, '__proto__'])
  for (const plan of [sample(4), sample(6), sample(17, true)]) {
    const result = randomizeRows(rows, plan, 0)
    const { draws, values, strata, totals } = result
    expect(randomizeRows(rows, plan, 0)).toEqual(result)
    expect(totals).toEqual([plan.size])
    expect(draws).toHaveLength(plan.size)
    if (!plan.replacement) expect(new Set(draws).size).toBe(plan.size)
    expect(strata.map((s) => [s.level, s.size])).toEqual([
      [1, 3],
      ['1', 2],
      ['__proto__', 1],
    ])
    expect(values).toEqual(
      rows.map((v, i) =>
        String(v ?? '').trim() ? draws.filter((row) => row === i).length : undefined,
      ),
    )
    expect(strata.map((s) => s.totals[0])).toEqual(
      plan.size === 4 ? [2, 1, 1] : plan.size === 6 ? [3, 2, 1] : [8, 6, 3],
    )
  }
})

it('retains exact ties for integer and decimal weights and breaks ties with the seed', () => {
  const rows = [0, 0, 0, 1, 1, 1]
  const margins = new Set<number>(),
    levels = new Set<number>()
  for (let seed = 0; seed < 50; seed++) {
    const reference = randomizeRows(rows, ratios(1, 3), seed)
    margins.add(reference.totals[0])
    for (const ratio of [
      ratios(0.1, 0.3),
      ratios(1e-300, 3e-300),
      ratios(1e307, 3e307),
      ratios(5e307, 1.5e308),
    ])
      expect(randomizeRows(rows, ratio, seed)).toEqual(reference)
    const result = randomizeRows([0, ...Array(4).fill(1), ...Array(7).fill(2)], sample(4), seed)
    levels.add(result.strata.findIndex((s) => s.totals[0] > s.size / 3))
  }
  expect(margins).toEqual(new Set([1, 2]))
  expect(levels).toEqual(new Set([0, 1, 2]))
})

it('keeps the exact group margins and each stratum quota rounded up or down', () => {
  // All positive compositions of 7 rows as strata and as two or more group totals.
  const compositions = Array.from({ length: 64 }, (_, mask) => {
    const sizes = [1]
    for (let i = 0; i < 6; i++) {
      if (mask & (1 << i)) sizes.push(1)
      else sizes[sizes.length - 1]++
    }
    return sizes
  })
  for (const [seed, sizes] of compositions.entries()) {
    const strata = sizes.flatMap((size, i) => Array<number>(size).fill(i))
    for (const totals of compositions.slice(1)) {
      const result = randomizeRows([...strata, undefined], counts(...totals), seed)
      const rows = sizes.map(() => totals.map(() => 0))
      for (let i = 0; i < 7; i++) rows[strata[i]][Number(result.values[i]) - 1]++
      deepStrictEqual(result.values[7], undefined)
      deepStrictEqual(result.draws, [])
      deepStrictEqual(result.totals, totals)
      deepStrictEqual(
        result.strata.map((s) => s.totals),
        rows,
      )
      deepStrictEqual(
        totals.map((_, j) => rows.reduce((s, row) => s + row[j], 0)),
        totals,
      )
      rows.forEach((row, i) =>
        row.forEach((v, j) => ok(Math.abs(v * 7 - sizes[i] * totals[j]) < 7)),
      )
    }
  }
})

it('matches the finite uniform probabilities for ordered pairs and stratified assignments across seeds', () => {
  const trials = 6000
  const pairCounts = new Map<string, number>()
  let first = 0
  for (let seed = 0; seed < trials; seed++) {
    const pair = randomizeRows([1, 1, 1], sample(2), seed).draws.join()
    pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + 1)
    if (randomizeRows([0, 1, 1, 1, 1, 1], counts(2, 4), seed).values[0] === 1) first++
  }
  expect(pairCounts.size).toBe(6)
  for (const observed of pairCounts.values())
    expect(Math.abs(observed - trials / 6)).toBeLessThan(150)
  expect(Math.abs(first - trials / 3)).toBeLessThan(180)
})

it('keeps equal groups balanced within each stratum even when overall sizes differ', () => {
  for (let n = 3; n <= 40; n++) {
    for (let k = 2; k <= n; k++) {
      const rows = Array.from({ length: n }, (_, i) => i % 3)
      const result = randomizeRows(rows, equal(k), n)
      deepStrictEqual(randomizeRows(rows, ratios(...Array(k).fill(0.1)), n), result)
      for (const totals of [result.totals, ...result.strata.map((s) => s.totals)])
        ok(Math.max(...totals) - Math.min(...totals) <= 1)
      deepStrictEqual(
        result.totals,
        result.totals.map((_, i) => result.values.filter((g) => g === i + 1).length),
      )
    }
  }
})

it('allocates an indivisible population across 100 groups and many strata reproducibly', () => {
  const rows = Array.from({ length: 1019 }, (_, i) => i % 73)
  const x = randomizeRows(rows, equal(100), 2147483647)
  expect(x.totals.filter((v) => v === 11)).toHaveLength(19)
  expect(x.totals.filter((v) => v === 10)).toHaveLength(81)
  expect(randomizeRows(rows, equal(100), 2147483647)).toEqual(x)
  expect(randomizeRows(rows, equal(100), 0).values).not.toEqual(x.values)
  for (const stratum of x.strata) expect(Math.max(...stratum.totals)).toBe(1)
})

it('rejects impossible plans, oversized allocation tables, invalid labels and invalid seeds', () => {
  for (const plan of [
    sample(0),
    sample(4),
    sample(1.5),
    sample(1000001, true),
    equal(1),
    equal(1.1),
    equal(4),
    equal(101),
    counts(1, 1),
    counts(2, 0, 1),
    counts(1.5, 1.5),
    ratios(0, 1),
    ratios(1, Infinity),
    ratios(1, NaN),
    ratios(1, 20),
    ratios(1),
  ])
    expect(() => randomizeRows([0, 0, 0], plan, 1)).toThrow(RangeError)
  // @ts-expect-error JavaScript callers may supply an invalid plan.
  expect(() => randomizeRows([0, 1], { kind: 'invalid' }, 1)).toThrow(RangeError)
  for (const seed of [-1, 2147483648, 0.2, Infinity, NaN])
    expect(() => randomizeRows([1], sample(1), seed)).toThrow(RangeError)
  for (const rows of [[], [undefined, ' '], [1, NaN], [1, Infinity]])
    expect(() => randomizeRows(rows, sample(1), 0)).toThrow(RangeError)
  expect(() =>
    randomizeRows(
      Array.from({ length: 10001 }, (_, i) => i),
      equal(100),
      0,
    ),
  ).toThrow(RangeError)
})
