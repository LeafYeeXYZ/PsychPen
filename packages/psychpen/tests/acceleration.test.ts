import { expect, it } from 'vite-plus/test'

import type { Compute } from '../src/core/compute.ts'
import { packedGram } from '../src/core/latent/gram.ts'
import { ordinalSample, ordinalSampleGpu } from '../src/core/latent/ordinalSample.ts'
import { mixedQr } from '../src/core/mixed/design.ts'
import { mixedModel } from '../src/core/mixed/index.ts'
import { acceleratedProfiles, estimateProfiles, profileFitsMemory } from '../src/core/profiles.ts'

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
