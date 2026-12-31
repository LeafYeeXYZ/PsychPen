import { expect, it, vi } from 'vite-plus/test'

import { mixedKernel } from '../src/core/kernels.ts'
import { prepare, sequence, type MixedInput } from '../src/core/mixed/design.ts'
import { mixedModel } from '../src/core/mixed/index.ts'
import { profiler } from '../src/core/mixed/profile.ts'
import * as runtime from '../src/core/wasm.ts'

function compare<T>(run: () => T) {
  const load = vi.spyOn(runtime, 'wasm')
  try {
    const result = run()
    const compiled = load.mock.calls.findIndex(([source]) => source === mixedKernel)
    expect(load.mock.results[compiled]?.value).toBeDefined()
    vi.stubGlobal('WebAssembly', undefined)
    expect(result).toEqual(run())
    return result
  } finally {
    vi.unstubAllGlobals()
    load.mockRestore()
  }
}

it('recovers negative AR(1), intercept and slope variances at irregular visits', () => {
  // Orthogonal sign contrasts give the exact marginal ML covariance in every eight groups.
  const visits = [0, 1, 3, 4]
  const ids = Uint32Array.from({ length: 1024 }, (_, i) => i % 256)
  const time = Float64Array.from(ids, (_, i) => visits[Math.floor(i / 256)])
  const outcome = new Float64Array(ids.length)
  for (let g = 0; g < 256; g++) {
    const a = g & 1 ? 1 : -1,
      b = g & 2 ? 1 : -1,
      c = g & 4 ? 1 : -1
    const noise = [c, a * b, a * c, b * c]
    let e = noise[0]
    for (const [j, t] of visits.entries()) {
      if (j) {
        const r = (-0.4) ** (t - visits[j - 1])
        e = r * e + Math.sqrt(1 - r * r) * noise[j]
      }
      outcome[g + 256 * j] = a + 0.5 * b * t + e
    }
  }
  const result = compare(() =>
    mixedModel({ method: 'ML', ids, outcome, time, fixed: [time], slope: time, blocks: [0] }),
  )
  for (const [i, value] of [1, 1, 0.25, 0, 0, -0.4].entries()) {
    expect(Math.abs(result.components[i] - value)).toBeLessThanOrEqual(1e-12)
  }
})

it.each([false, true])('matches grouped reductions with random slope %s', (slope) => {
  const length = 16389
  const ids = Uint32Array.from({ length }, (_, i) => i % 4097)
  const x = Float64Array.from(ids, (_, i) => Math.floor(i / 4097))
  const y = x.map((t, i) => 0.3 * t + (ids[i] % 7) + Math.sin(i))
  const input: MixedInput = {
    method: 'REML',
    ids,
    outcome: y,
    fixed: [x, x.map((_, i) => Math.cos(i))],
    blocks: [0, 1],
    slope: slope ? x : undefined,
    time: slope ? x : undefined,
  }
  const data = prepare(input, sequence(input))
  compare(() => {
    const fit = profiler(data)
    const parameters = slope ? [1.3, -0.25, 0.6, 0.12] : [0.9]
    return [
      fit(parameters, false, true),
      fit(parameters.with(parameters.length - 1, -0.37), false, true),
      fit(parameters, true, true),
    ]
  })
})
