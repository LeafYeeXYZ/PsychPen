import { afterEach, expect, it, vi } from 'vite-plus/test'

import { bootstrap } from '../src/core/bootstrap.ts'
import { multiple, multiplePlan } from '../src/core/mediation/multiple.ts'
import { mediationPaths } from '../src/core/mediation/paths.ts'
import { type Plan, threads } from '../src/core/parallel/jobs.ts'
import { processor } from '../src/core/parallel/processor.ts'
import { estimateProfiles, profilePlan } from '../src/core/profiles.ts'

afterEach(() => vi.unstubAllGlobals())

it('limits concurrency by available memory, cores, workload and independent tasks', () => {
  vi.stubGlobal('navigator', { hardwareConcurrency: 48, deviceMemory: 2 })
  expect(threads(20, 1, 20)).toBe(8)
  expect(threads(20, 1, 4)).toBe(4)
  expect(threads(20, 32 * 1024 ** 2, 20)).toBe(3)
  expect(threads(0.5, 1, 20)).toBe(1)
  vi.stubGlobal('navigator', { hardwareConcurrency: 2 })
  expect(threads(20, 1, 20)).toBe(2)
  vi.stubGlobal('WebAssembly', undefined)
  expect(threads(20, 1, 20)).toBe(1)
})

// Reverse completion order and drop one reply to exercise local replay.
function reverse<T>(plan: Plan<T>) {
  let step = plan.next(),
    phases = 0
  while (!step.done) {
    phases++
    const { model, workers, next } = step.value
    const pool = Array.from({ length: workers }, processor)
    let first = true
    for (;;) {
      const tasks = pool.map((run) => {
        const task = next()
        if (!task) return
        const result = run({ model: first ? model : undefined, input: task.input })
        return () => task.finish(first && run === pool[0] ? null : result)
      })
      if (!tasks[0]) break
      for (const reply of tasks.toReversed()) reply?.()
      first = false
    }
    step = plan.next()
  }
  expect(phases).toBeGreaterThan(0)
  return step.value
}

it('retries singular resamples without consuming random draws for the next group', () => {
  const groups = [0, 1].map((g) =>
    [2, 3, 5, 7].map((p, j) =>
      Float64Array.from({ length: 3000 }, (_, i) => (j === 0 ? Number(i === g) : i % p)),
    ),
  )
  const job = { groups, ...mediationPaths(2, 0, true), nM: 2, serial: true, B: 3000, seed: 42 }
  vi.stubGlobal('navigator', { hardwareConcurrency: 1 })
  const expected = multiple(job)
  expect(expected.attempts.every((n) => n > job.B)).toBe(true)
  vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
  const steps: number[] = []
  const result = reverse(multiplePlan(job, (step) => steps.push(step)))
  expect(steps).toEqual(Array.from({ length: 6000 }, (_, i) => i + 1))
  expect(result).toEqual(expected)
})

it.each([true, false])(
  'keeps profile ties, discarded starts, progress and posteriors (varying=%s)',
  (varying) => {
    const input = () => ({
      columns: [3, 5, 7].map((p) =>
        Float64Array.from({ length: 1100 }, (_, i) => (i % p) + 5 * (i % 2)),
      ),
      maxClasses: 4,
      starts: 8,
      seed: 123,
      varying,
      standardized: false,
      selected: 2,
    })
    vi.stubGlobal('navigator', { hardwareConcurrency: 1 })
    const messages: string[] = []
    const expected = estimateProfiles(input(), (v) => messages.push(v))
    vi.stubGlobal('navigator', { hardwareConcurrency: 8 })
    const received: string[] = []
    expect(reverse(profilePlan(input(), (v) => received.push(v)))).toEqual(expected)
    expect(received).toEqual(messages)
  },
)

it('preserves arbitrary statistic closures and their call order', () => {
  let calls = 0
  const result = bootstrap(
    Array.from({ length: 3000 }, (_, i) => i),
    () => ++calls,
    { samples: 3000 },
  )
  expect(result.estimate).toBe(1)
  expect(calls).toBe(3001)
})
