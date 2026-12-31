import { afterEach, expect, it, vi } from 'vite-plus/test'

import { latentModel, latentPlan } from '../src/core/latent/index.ts'
import { prepareSem } from '../src/core/latent/prepare.ts'
import * as jobs from '../src/core/parallel/jobs.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { numericRows } from './datasets.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const names = Array.from({ length: 9 }, (_, i) => 'x' + (i + 1))
const fields = [...names, 'sex']
const records = numericRows('HS1939', fields).map((row) =>
  Object.fromEntries(fields.map((k, j) => [k, row[j]])),
)

it.each(['latent', 'path', 'fiml'])('preserves joint SEM draws for unequal groups (%s)', (kind) => {
  const latent = kind === 'latent'
  const rows =
    kind === 'fiml' ? records.map((row, i) => (i % 7 ? row : { ...row, x3: null })) : records
  const [a, b, c] = latent ? ['A', 'B', 'C'] : names
  const { input } = prepareSem(rows, {
    factors: latent
      ? [a, b, c].map((name, i) => ({ name, items: names.slice(3 * i, 3 * i + 3) }))
      : [],
    equations: [
      { outcome: b, predictors: [a] },
      { outcome: c, predictors: [b, a] },
    ],
    estimator: 'ML',
    missing: kind === 'fiml' ? 'fiml' : 'listwise',
    group: 'sex',
    B: 131,
    seed: 2026,
  })
  const messages: string[] = []
  vi.stubGlobal('WebAssembly', undefined)
  const expected = latentModel(input, (s) => messages.push(s))
  vi.unstubAllGlobals()
  expect(expected.n).toEqual([146, 155])
  expect(expected.boot?.used).toBe(latent ? 128 : input.B)
  expect(expected.boot?.rows).toHaveLength(10)

  // Force the parallel branch for a small fixture, including a partial final batch.
  vi.spyOn(jobs, 'threads').mockReturnValue(3)
  const received: string[] = []
  const plan = latentPlan(input, (s) => received.push(s))
  const phase = plan.next()
  if (phase.done) throw Error('Missing SEM phase')
  const { model, next } = phase.value
  expect(model.kind).toBe('sem')
  const solve = processor()
  const replies: (() => void)[] = []
  for (let task = next(); task; task = next()) {
    const { input: indices, finish } = task
    const result = solve({
      model: replies.length ? undefined : structuredClone(model),
      input: indices,
    })
    const drop = replies.length === 1
    replies.push(() => finish(drop ? null : result))
  }
  expect(replies.length).toBeGreaterThan(2)
  for (const reply of replies.toReversed()) reply()
  expect(plan.next()).toEqual({ done: true, value: expected })
  expect(received).toEqual(messages)
})
