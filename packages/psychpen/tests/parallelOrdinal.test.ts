import { afterEach, expect, it, vi } from 'vite-plus/test'

import { ordinalSample, ordinalSamplePlan } from '../src/core/latent/ordinalSample.ts'
import { polyMatrix, polyMatrixPlan } from '../src/core/ordinal.ts'
import * as jobs from '../src/core/parallel/jobs.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { uniformSampler } from '../src/core/random.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function replay<T>(plan: jobs.Plan<T>, modes: string[]) {
  vi.spyOn(jobs, 'threads').mockImplementation((_work, _bytes, limit) => Math.min(3, limit))
  const seen: string[] = []
  let step = plan.next()
  while (!step.done) {
    const { model, workers, next } = step.value
    if (model.kind !== 'ordinal') throw Error('Unexpected phase')
    seen.push(model.mode)
    const pool = Array.from({ length: workers }, processor)
    const replies: (() => void)[] = []
    for (let task = next(); task; task = next()) {
      const current = task
      const run = pool[replies.length % workers]
      const result = run(
        structuredClone({ model: replies.length < workers ? model : undefined, input: task.input }),
      )
      const missing = replies.length === 1
      replies.push(() => current.finish(missing ? null : result))
    }
    for (const reply of replies.toReversed()) reply()
    step = plan.next()
  }
  expect(seen).toEqual(modes)
  return step.value
}

it('keeps polychoric corrections and item order across ordinal batches', () => {
  const rng = uniformSampler(987)
  const items = Array.from({ length: 12 }, (_, i) =>
    Float64Array.from({ length: 100 }, () => Math.floor(rng() * (2 + (i % 7)))),
  )
  const expected = polyMatrix(items)
  expect(replay(polyMatrixPlan(items), ['polychoric'])).toEqual(expected)
})

it('preserves WLSMV pair scores and compensated sums across out-of-order panels and retries', () => {
  const rng = uniformSampler(42)
  const items = [2, 5, 8, 3, 0].map((k) =>
    Float64Array.from({ length: 16399 }, () => (k ? Math.floor(rng() * k) : rng())),
  )
  vi.stubGlobal('WebAssembly', undefined)
  const expected = ordinalSample(items, 4, 1)
  vi.unstubAllGlobals()
  expect(replay(ordinalSamplePlan(items, 4, 1), ['wls', 'gram'])).toEqual(expected)
})
