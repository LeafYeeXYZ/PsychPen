import { estimateProfiles } from 'psychpen/profiles'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { profilePlan, processor, type Request } from '#psychpen-parallel'

import { runParallel } from '../src/lib/calculates/parallel'

afterEach(() => vi.unstubAllGlobals())

const input = () => ({
  columns: [5, 7, 11].map((p) =>
    Float64Array.from({ length: 1200 }, (_, i) => (i % p) + 10 * (i % 2)),
  ),
  maxClasses: 3,
  starts: 12,
  seed: 42,
  standardized: true,
  varying: false,
})

it.each(['none', 'startup', 'message', 'send'])(
  'releases the pool and preserves results (failure mode: %s)',
  async (failure) => {
    vi.stubGlobal('navigator', { hardwareConcurrency: 1 })
    const expected = estimateProfiles(input())
    let started = 0,
      closed = 0,
      sent = 0
    class Child extends EventTarget {
      compute = processor()
      constructor() {
        super()
        if (failure === 'startup' && started === 1) throw Error('unavailable')
        started++
      }
      postMessage(request: Request) {
        const drop = ++sent === 3
        if (drop && failure === 'send') throw Error('blocked')
        queueMicrotask(() => {
          if (drop && failure === 'message') this.dispatchEvent(new Event('messageerror'))
          else this.dispatchEvent(new MessageEvent('message', { data: this.compute(request) }))
        })
      }
      terminate() {
        closed++
      }
    }
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 })
    vi.stubGlobal('Worker', Child)
    expect(await runParallel(profilePlan(input()))).toEqual(expected)
    expect(started).toBe(failure === 'startup' ? 1 : 4)
    expect(closed).toBe(started)
    if (failure === 'none') expect(sent).toBe(24)
  },
)
