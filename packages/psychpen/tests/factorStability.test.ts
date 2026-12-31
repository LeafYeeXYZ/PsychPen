import assert from 'node:assert/strict'

import { efa, type EFAOptions } from 'psychpen/factors'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { factorPlan, type FactorInput } from '../src/core/factors/index.ts'
import { transpose } from '../src/core/matrix.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { numericRows } from './datasets.ts'

afterEach(() => vi.unstubAllGlobals())
const names = ['N1', 'N2', 'N3', 'C1', 'C2', 'C3']
const records = numericRows('bfi', names)
const columns = transpose(records.slice(0, 600))
const target = columns.map((_, i) => (i < 3 ? [null, 0] : [0, null]))
const options: EFAOptions = {
  rotation: 'target',
  factors: 2,
  target,
  iterations: 10,
  bootstrap: 10,
}

it('keeps the original axes and returns aligned percentile intervals and factor stability', () => {
  const base = efa(columns, { ...options, bootstrap: 0 })
  const reference = base.loadings.map(([x, y]) => [-y, x])
  const result = efa(columns, { ...options, reference })
  expect(result.loadings).toEqual(base.loadings)
  expect(result.spectrum).toEqual(base.spectrum)
  expect(result.congruence?.order).toEqual([1, 0])
  expect(result.congruence?.signs).toEqual([-1, 1])
  expect(result.congruence?.aligned).toEqual(reference)
  const fit = result.bootstrap
  assert(fit)
  expect(fit.admissible).toBe(true)
  expect(fit.valid).toBe(10)
  expect(fit.confidence).toBe(0.95)
  // Recomputed in tests/rotationReference.mjs with R sample.int and 100/150 digit arithmetic.
  expect(fit.lower[0][0]).toBeCloseTo(0.7669756100057176, 12)
  expect(fit.upper[5][1]).toBeCloseTo(0.6359491613942373, 12)
  expect(fit.congruence[1]).toBeCloseTo(0.9958358595727518, 12)
  expect(fit.primary).toEqual([1, 1, 1, 1, 1, 1])
  const narrower = efa(columns, { ...options, confidence: 0.8 }).bootstrap
  assert(narrower)
  expect(narrower.lower[0][0]).toBeGreaterThan(fit.lower[0][0])
  expect(narrower.upper[0][0]).toBeLessThan(fit.upper[0][0])
  expect(efa(columns, { ...options, seed: 42 }).bootstrap?.congruence).not.toEqual(fit.congruence)
})

it('suppresses unstable intervals, reports failed correlations and excludes improper draws', () => {
  const few = efa(transpose(records.slice(0, 50)), options).bootstrap
  assert(few)
  expect(few.admissible).toBe(true)
  expect(few.valid).toBe(8)
  expect(few.failures.improper).toBe(2)
  expect(few.lower.flat().every(Number.isNaN)).toBe(true)
  expect(few.primary.every(Number.isFinite)).toBe(true)
  const none = efa(transpose(records.slice(0, 10)), options).bootstrap
  assert(none)
  expect(none.admissible).toBe(false)
  expect(none.valid).toBe(0)
  expect(none.failures.correlation + none.failures.improper).toBe(none.attempts)
  expect(none.upper.flat().every(Number.isNaN)).toBe(true)
  expect(none.congruence.every(Number.isNaN)).toBe(true)
})

it('refits polychoric and mixed matrices on sampled rows, excluding lost categories', () => {
  const ordinal = efa(columns, { ...options, ordinal: true }).bootstrap
  assert(ordinal)
  const mixed = efa(columns, { ...options, ordinalItems: [0, 1] }).bootstrap
  assert(mixed)
  expect(ordinal.valid).toBe(10)
  expect(mixed.valid).toBe(10)
  expect(ordinal.lower).not.toEqual(mixed.lower)
  const sparse = columns.map((col, i) => (i ? col : [7, ...col.slice(1)]))
  const incomplete = efa(sparse, { ...options, ordinalItems: [0] }).bootstrap
  assert(incomplete)
  expect(incomplete.failures.correlation).toBeGreaterThan(0)
  expect(incomplete.valid + incomplete.failures.correlation).toBe(10)
})

it('replays dropped or reversed Worker replies without changing the seeded result', () => {
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
  const input: FactorInput = {
    columns: transpose(records).map((x) => new Float64Array(x)),
    seed: 2026,
    ordinal: false,
    requested: 2,
    extraction: 'minres',
    compare: [],
    iterations: 10,
    rotation: 'oblimin',
    bootstrap: 90,
  }
  const plan = factorPlan(input)
  let step = plan.next()
  let workers = 0
  while (!step.done) {
    const phase = step.value
    if (phase.model.kind === 'stability') workers = phase.workers
    const run = processor()
    const replies: (() => void)[] = []
    for (let task = phase.next(); task; task = phase.next()) {
      const { input: buffer, finish } = task
      const result = run({ model: replies.length ? undefined : phase.model, input: buffer })
      const dropped = replies.length === 1
      replies.push(() => finish(dropped ? null : result))
    }
    for (const reply of replies.toReversed()) reply()
    step = plan.next()
  }
  expect(workers).toBeGreaterThan(1)
  expect(workers).toBeLessThan(8)
  vi.stubGlobal('WebAssembly', undefined)
  const single = factorPlan(input).next()
  expect(single.done).toBe(true)
  expect(single.value).toEqual(step.value)
})

it('validates sample counts, levels, rotation settings and reference dimensions', () => {
  for (const overrides of [
    { bootstrap: 9 },
    { bootstrap: 10.1 },
    { bootstrap: 10001 },
    { confidence: 0 },
    { confidence: 1 },
    { confidence: NaN },
    { target: undefined },
    { factors: 0 },
    { reference: [[1, 2]] },
  ])
    expect(() => efa(columns, { ...options, ...overrides })).toThrow()
  expect(() => efa(columns, { rotation: 'varimax', target })).toThrow()
})
