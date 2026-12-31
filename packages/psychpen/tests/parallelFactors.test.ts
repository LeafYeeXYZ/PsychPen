import { afterEach, expect, it, vi } from 'vite-plus/test'

import { exploratory, factorPlan, type FactorInput } from '../src/core/factors/index.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { normalSampler } from '../src/core/random.ts'
import * as runtime from '../src/core/wasm.ts'
import { numericRows } from './datasets.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('keeps consecutive normal draws across SIMD tails, MT boundaries and batch restores', () => {
  const load = vi.spyOn(runtime, 'wasm')
  const coordinator = normalSampler(2147483647, 100000)
  const worker = normalSampler(0, 100000)
  expect(load.mock.results[0]?.value).toBeDefined()
  const { fill, draw } = normalSampler(2147483647)
  for (const size of [311, 1, 624, 937, 8193]) {
    const snapshot = coordinator.reserve(3, size)
    expect(worker.restore(snapshot)).toBe(3)
    const received = new Float64Array(3 * size)
    for (let i = 0; i < 3; i++) worker.fill(received.subarray(i * size, (i + 1) * size))
    const expected = new Float64Array(received.length)
    fill(expected)
    expect(received).toEqual(expected)
    expect(coordinator.draw()).toBe(draw())
  }
})

it('replays dropped EFA batches and oblique starts without changing ordered results', () => {
  const names = Array.from('ACENO').flatMap((x) => [1, 2, 3, 4, 5].map((j) => x + j))
  const rows = numericRows('bfi', names)
  const input: FactorInput = {
    columns: names.map((_, j) => Float64Array.from(rows, (row) => row[j])),
    ordinal: false,
    requested: 5,
    compare: [],
    extraction: 'minres',
    rotation: 'oblimin',
    iterations: 101,
    seed: 2026,
  }
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
  const messages: string[] = []
  const plan = factorPlan(input, (m) => messages.push(m))
  const phases: string[] = []
  let step = plan.next()
  while (!step.done) {
    const { model, workers, next } = step.value
    phases.push(model.kind)
    expect(workers).toBeGreaterThan(1)
    const run = processor()
    const replies: (() => void)[] = []
    for (let task = next(); task; task = next()) {
      const { finish } = task
      const result = run({ model: replies.length ? undefined : model, input: task.input })
      const drop = replies.length === 1
      replies.push(() => finish(drop ? null : result))
    }
    for (const reply of replies.toReversed()) reply()
    step = plan.next()
  }
  expect(phases).toEqual(['efa', 'rotation'])
  vi.stubGlobal('WebAssembly', undefined)
  const expected: string[] = []
  expect(step.value).toEqual(exploratory(input, (m) => expected.push(m)))
  expect(messages).toEqual(expected)
})
