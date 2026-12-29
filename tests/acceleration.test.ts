import { expect, it, vi } from 'vite-plus/test'

import type { Compute } from '../packages/psychpen/src/core/compute.ts'
import { packedGram } from '../packages/psychpen/src/core/latent/gram.ts'
import {
  ordinalSample,
  ordinalSampleGpu,
} from '../packages/psychpen/src/core/latent/ordinalSample.ts'
import { mixedQr } from '../packages/psychpen/src/core/mixed/design.ts'
import { mixedModel } from '../packages/psychpen/src/core/mixed/index.ts'
import {
  acceleratedProfiles,
  estimateProfiles,
  profileFitsMemory,
} from '../packages/psychpen/src/core/profiles.ts'
import { withGpu } from '../src/lib/calculates/gpu'
import { multilevelDesign, longitudinalDesign } from '../src/lib/calculates/mixedDesign'
import { profileInput } from '../src/lib/calculates/profileReport'

const dot = (a: Float64Array, b: Float64Array) => a.reduce((s, v, i) => s + v * b[i], 0)

// Emulate the shader's signed byte dot products independently of WebGPU.
const gram: Compute = ({ input, output }) => {
  const bytes = new Int8Array(input[0].buffer)
  const [q, width] = new Uint32Array(input[1].buffer)
  const words = new Int32Array(output / 4)
  for (let i = 0, t = 0; i < q; i++)
    for (let j = 0; j <= i; j++, t++) {
      for (let r = 0; r < width * 4; r++) {
        const index = (r >> 2) * 32 + (r & 3)
        for (let a = 0; a < 8; a++)
          for (let b = 0; b < 8 - a; b++)
            words[8 * t + a + b] +=
              bytes[i * width * 32 + index + a * 4] * bytes[j * width * 32 + index + b * 4]
      }
    }
  return Promise.resolve(words.buffer)
}

it('recovers signed products across unequal scales and partial packs', async () => {
  const x = Float64Array.of(-1, 0.125, -0.5, Math.PI, 0, 0.7, -1e-8)
  const y = Float64Array.of(2, 1, 4, -0.5, 1, 3, 7).map((v) => v * 1e6)
  const actual = await packedGram([x, y], gram)
  const expected = x.reduce((s, v, i) => s + v * y[i], 0)
  expect(Math.abs(actual[1] / expected - 1)).toBeLessThan(1e-12)
  await expect(packedGram([x, y], () => Promise.resolve(new ArrayBuffer(96)))).rejects.toThrow(
    'norm',
  )
})

it('combines complete and partial WLSMV panels', async () => {
  const columns = [1, 2, 4].map((bit) =>
    Float64Array.from({ length: 8201 }, (_, i) => Number(!!(i & bit))),
  )
  const cpu = ordinalSample(columns, 3, 1)
  const gpu = await ordinalSampleGpu(columns, 3, 1, gram)
  for (const [i, row] of cpu.gamma.entries())
    for (const [j, v] of row.entries())
      expect(Math.abs(gpu.gamma[i][j] - v) / Math.max(1, Math.abs(v))).toBeLessThanOrEqual(1e-12)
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
  const rows = Array.from({ length: 50001 }, (_, i) => ({ x: i % 7, y: i % 17 }))
  const job = profileInput(rows, {
    variables: ['x', 'y'],
    maxClasses: 1,
    starts: 5,
    seed: 123,
    scale: 'z',
    variance: 'equal',
  })
  expect(estimateProfiles(job).counts).toEqual([rows.length])
  expect(profileFitsMemory(1_000_000, 30, 8)).toBe(false)
})

it('reuses original starts after unusable GPU results and preserves inputs for retries', async () => {
  const columns = [3, 7].map((k) =>
    Float64Array.from({ length: 100 }, (_, i) => (i % k) + 10 * (i % 2)),
  )
  const input = {
    columns,
    maxClasses: 2,
    starts: 5,
    seed: 2026,
    varying: false,
    standardized: true,
  }
  const copy = columns.map((x) => x.slice())
  const result = await acceleratedProfiles(input, ({ output }) =>
    Promise.resolve(new ArrayBuffer(output)),
  )
  expect(columns).toEqual(copy)
  expect(result).toEqual(estimateProfiles({ ...input, columns: copy }))
})

it('runs CPU exactly once if the GPU is absent or device creation fails', async () => {
  for (const gpu of [
    undefined,
    {
      requestAdapter: () =>
        Promise.resolve({
          requestDevice: () => Promise.reject(Error('lost')),
        }),
    },
  ]) {
    vi.stubGlobal('navigator', { gpu })
    try {
      const cpu = vi.fn(() => 123)
      expect(await withGpu(() => Promise.resolve(0), cpu)).toBe(123)
      expect(cpu).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  }
})

it('fits balanced multilevel and longitudinal designs above the old row limits', () => {
  const error = [1, -2, 2, -2, 1]
  const rows = Array.from({ length: 500010 }, (_, i) => {
    const id = Math.floor(i / 5),
      time = i % 5
    return { id, time, y: 10 + (id % 2 ? 3 : -3) + 2 * time + error[time] }
  })
  const hlm = multilevelDesign(rows, { cluster: 'id', y: 'y' })
  const lmm = longitudinalDesign(rows, { subject: 'id', time: 'time', y: 'y' })
  for (const design of [hlm, lmm]) {
    const fixed = design.terms.map((t) => t.values)
    const model = mixedModel({
      outcome: design.outcome,
      ids: Uint32Array.from(design.ids),
      fixed,
      blocks: fixed.map(() => 0),
      method: 'REML',
    })
    expect(model.fixed[0][0]).toBeCloseTo(fixed.length ? 10 : 14, 10)
    if (fixed.length) expect(model.fixed[1][0]).toBeCloseTo(2, 10)
    const groups = rows.length / 5
    const residual = (groups * (fixed.length ? 14 : 54)) / (4 * groups - fixed.length)
    expect(Math.abs(model.components[1] / residual - 1)).toBeLessThanOrEqual(1e-12)
    const between = (9 * groups) / (groups - 1) - residual / 5
    expect(Math.abs(model.components[0] / between - 1)).toBeLessThanOrEqual(1e-12)
  }
}, 15000)
