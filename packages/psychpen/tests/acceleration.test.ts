import { expect, it, vi } from 'vite-plus/test'

import { gramKernel } from '../src/core/kernels.ts'
import { ordinalSample } from '../src/core/latent/ordinalSample.ts'
import { mixedQr } from '../src/core/mixed/design.ts'
import { mixedModel } from '../src/core/mixed/index.ts'
import { estimateProfiles, profileFitsMemory } from '../src/core/profiles.ts'
import * as runtime from '../src/core/wasm.ts'

const dot = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0)

function accelerated<T>(run: () => T) {
  const load = vi.spyOn(runtime, 'wasm')
  try {
    const result = run()
    expect(load.mock.results[0]?.value).toBeDefined()
    return result
  } finally {
    load.mockRestore()
  }
}

function withoutWasm<T>(run: () => T) {
  vi.stubGlobal('WebAssembly', undefined)
  try {
    return run()
  } finally {
    vi.unstubAllGlobals()
  }
}

it('matches all WLSMV products across complete and partial panels with an odd column count', () => {
  const columns = [1, 2, 4, 8, 16].map((bit) =>
    Float64Array.from({ length: 8201 }, (_, i) => Number(!!(i & bit))),
  )
  const run = () => ordinalSample(columns, 5, 1)
  const result = accelerated(run)
  expect(result.gamma).toHaveLength(15)
  expect(result).toEqual(withoutWasm(run))
})

it('falls back when compilation is blocked or memory cannot be reserved', () => {
  expect(runtime.wasm(gramKernel, 0, 'qr')).toBeUndefined()
  expect(runtime.wasm('AAAA', 0)).toBeUndefined()
  expect(runtime.wasm(gramKernel, 2 ** 32)).toBeUndefined()
  expect(withoutWasm(() => runtime.wasm(gramKernel, 0, 'gram'))).toBeUndefined()
})

it('retains cross-products when the first QR panels lack a predictor', () => {
  const x = Float64Array.from({ length: 147 }, (_, i) => (i > 64 ? 1 : 0))
  const cols = [x.map(() => 1), x, x.map((v, i) => v + (i % 7))]
  const qr = mixedQr(cols, 8)
  expect(qr[0].length).toBe(3)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j <= i; j++) expect(dot(qr[i], qr[j])).toBeCloseTo(dot(cols[i], cols[j]), 9)
})

it('accepts a large profile sample within the memory budget', () => {
  const length = 50001
  const columns = [7, 17].map((k) => Float64Array.from({ length }, (_, i) => i % k))
  const job = {
    columns,
    maxClasses: 1,
    starts: 5,
    seed: 123,
    standardized: true,
    varying: false,
  }
  expect(estimateProfiles(job).counts).toEqual([length])
  expect(profileFitsMemory(1_000_000, 30, 8)).toBe(false)
})

it.each([false, true])('keeps all profile starts and assignments with varying=%s', (varying) => {
  const columns = [5, 7, 13].map((k) =>
    Float64Array.from({ length: 2501 }, (_, i) => (i % k) + 10 * (i % 3)),
  )
  const run = () =>
    estimateProfiles({
      columns: columns.map((col) => col.slice()),
      maxClasses: 3,
      starts: 5,
      seed: 2026,
      varying,
      standardized: true,
      selected: 3,
    })
  const result = accelerated(run)
  expect(result.chosen.k).toBe(3)
  expect(result).toEqual(withoutWasm(run))
})

it('fits balanced multilevel and longitudinal designs above the old row limits', () => {
  const error = [1, -2, 2, -2, 1]
  const length = 500010
  const ids = Uint32Array.from({ length }, (_, i) => Math.floor(i / 5))
  const time = Float64Array.from({ length }, (_, i) => i % 5)
  const outcome = time.map((t, i) => 10 + (ids[i] % 2 ? 3 : -3) + 2 * t + error[t])
  for (const fixed of [[], [time]]) {
    const model = mixedModel({
      outcome,
      ids,
      fixed,
      blocks: fixed.map(() => 0),
      method: 'REML',
    })
    expect(model.fixed[0][0]).toBeCloseTo(fixed.length ? 10 : 14, 10)
    if (fixed.length) expect(model.fixed[1][0]).toBeCloseTo(2, 10)
    const groups = length / 5
    const residual = (groups * (fixed.length ? 14 : 54)) / (4 * groups - fixed.length)
    expect(Math.abs(model.components[1] / residual - 1)).toBeLessThanOrEqual(1e-12)
    const between = (9 * groups) / (groups - 1) - residual / 5
    expect(Math.abs(model.components[0] / between - 1)).toBeLessThanOrEqual(1e-12)
  }
}, 15000)
