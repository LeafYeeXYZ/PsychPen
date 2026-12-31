import { efa } from 'psychpen/factors'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { exploratory, factorPlan, type FactorInput } from '../src/core/factors/index.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { numericRows } from './datasets.ts'
import mixed from './precision/mixedEfa.json'

afterEach(() => vi.unstubAllGlobals())

function balanced(same: number, different: number) {
  const patterns = [
    [1, 1, 1],
    [1, 1, -1],
    [1, -1, 1],
    [-1, 1, 1],
  ].flatMap((row, i) => Array.from({ length: i === 0 ? same : different }, () => row))
  return [0, 1, 2].map((j) => [...patterns.map((r) => r[j]), ...patterns.map((r) => -r[j])])
}

const settings = { ordinal: true, seed: 4367, iterations: 10, parallel: 'permutation' as const }

it('re-estimates balanced tetrachoric roots and uses category means for regression scores', () => {
  const columns = balanced(27, 8)
  const original = structuredClone(columns)
  const fit = efa(columns, { ...settings, scores: 'regression' })
  expect(columns).toEqual(original)
  expect(fit.parallel).toEqual({
    method: 'permutation',
    valid: 10,
    attempts: 10,
    failures: { correlation: 0, extraction: 0 },
  })
  expect(fit.suggested).toBe(1)
  // benchmarks/precision/ordinalParallel.py uses R shuffles and analytic tetrachoric estimates.
  const actual = [
    fit.spectrum[0][1],
    ...fit.spectrum.map((row) => row[2]),
    fit.scores?.weights[0][0] ?? NaN,
    fit.scores?.values[0][0] ?? NaN,
  ]
  const expected = [
    1.6570949188815167, 0.942477748667523, 0, 0, 0.3531154218811724, 0.8452360299011334,
  ]
  expected.forEach((x, i) => expect(Math.abs(actual[i] - x)).toBeLessThanOrEqual(1e-12))
  expect(
    efa(
      columns.map((col) => col.map((x) => (x > 0 ? 37 : -4))),
      { ...settings, scores: 'regression' },
    ),
  ).toEqual(fit)
})

it('counts invalid correlation draws and rejects unusable reference distributions', () => {
  const items = balanced(2, 1)
  const options = { ...settings, seed: 45 }
  expect(efa(items, { ...options, iterations: 40 }).parallel).toMatchObject({
    valid: 33,
    attempts: 40,
    failures: { correlation: 7, extraction: 0 },
  })
  expect(() => efa(items, options)).toThrow(RangeError)
  expect(() => efa(items, { ...options, ordinal: false })).toThrow(RangeError)
  // @ts-expect-error Unknown reference methods must fail in JavaScript too.
  expect(() => efa(items, { ...options, parallel: 'binary' })).toThrow(RangeError)
})

it('keeps mixed pairs in input order and re-estimates their permuted correlations', () => {
  const options = { ...settings, ordinal: false, ordinalItems: [1, 3], iterations: 30 }
  const fit = efa(mixed.columns, options)
  expect(fit.parallel.valid).toBeGreaterThanOrEqual(10)
  const normal = efa(mixed.columns, { ...options, parallel: 'normal' })
  expect(fit.correlationMatrix).toEqual(normal.correlationMatrix)
  expect(fit.spectrum).not.toEqual(normal.spectrum)
  const recoded = mixed.columns.map((col, j) => (j % 2 ? col.map((x) => x ** 3) : col))
  expect(efa(recoded, options)).toEqual(fit)
})

it('replays shuffled draws in order and retains the old rotation stream', () => {
  const names = ['N1', 'N2', 'N3', 'N4', 'E1', 'E2', 'E3', 'E4']
  const rows = numericRows('bfi', names).slice(0, 500)
  const input: FactorInput = {
    ...settings,
    iterations: 64,
    requested: 2,
    rotation: 'oblimin',
    extraction: 'minres',
    compare: [],
    columns: names.map((_, j) => Float64Array.from(rows, (row) => (row[j] >= 4 ? 1 : 0))),
  }
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
  const plan = factorPlan(input)
  const phase = plan.next()
  if (phase.done) throw new Error('Expected permutation jobs')
  const { model, next, workers } = phase.value
  expect(model.kind).toBe('efa')
  expect(workers).toBeGreaterThan(1)
  expect(workers).toBeLessThanOrEqual(7)
  const run = processor()
  const replies: (() => void)[] = []
  for (let task = next(); task; task = next()) {
    const { input: buffer, finish } = task
    const indices = new Uint32Array(buffer)
    for (const [i, col] of input.columns.entries()) {
      const order = indices.subarray(i * col.length, (i + 1) * col.length)
      expect(new Set(order).size).toBe(col.length)
      expect(order.every((j) => j < col.length)).toBe(true)
    }
    const out = run({ model: replies.length ? undefined : model, input: buffer })
    const drop = replies.length === 4
    replies.push(() => finish(drop ? null : out))
  }
  for (const reply of replies.toReversed()) reply()
  const result = plan.next()
  vi.stubGlobal('WebAssembly', undefined)
  const serial = exploratory(input)
  expect(result).toEqual({ done: true, value: serial })
  const old = exploratory({ ...input, parallel: undefined })
  expect(serial.items).toEqual(old.items)
  expect(old).toEqual(exploratory({ ...input, parallel: 'normal' }))
})
