import { describe, it, expect, vi } from 'vite-plus/test'

import { multiple } from '../src/core/mediation/multiple'
import { mediationPaths } from '../src/core/mediation/paths'
import { rowSampler } from '../src/core/mediation/sample'
import * as runtime from '../src/core/wasm'
import { mediation, moderatedMediation, multipleMediation } from '../src/mediation'

const sample = Array.from({ length: 160 }, (_, i) => {
  const x = Math.sin(i * 0.73),
    z = Math.cos(i * 0.31)
  const a = 0.85 * x + 0.25 * z + Math.cos(i * 0.4),
    b = 0.5 * a + 0.45 * x + Math.sin(i * 0.27)
  return { x, z, a, b, y: 0.6 * b + 0.5 * a - 0.3 * x + Math.cos(i * 0.7), g: i % 2 }
})
describe('多重中介的整行重抽样', () => {
  it('assigns the same bootstrap stream to each group regardless of which group appears first', () => {
    const run = (rows: typeof sample, labels: (string | number)[]) =>
      multipleMediation(
        rows.map((r) => r.x),
        [rows.map((r) => r.a)],
        rows.map((r) => r.y),
        { group: rows.map((r) => labels[r.g]), bootstrap: 100, seed: 2026 },
      )
    const reordered = sample.toSorted((a, b) => b.g - a.g)
    for (const labels of [
      ['G10', 'G2'],
      [1, -2],
    ]) {
      const result = run(sample, labels)
      expect(result.estimates.map((e) => e.group)).toEqual([labels[1], labels[0]])
      expect(result.differences[0]).toMatchObject({ first: labels[1], second: labels[0] })
      expect(result).toEqual(run(reordered, labels))
    }
  })
  it('keeps one sampling stream when the index width changes between groups', () => {
    const draw = rowSampler(2147483647)
    vi.stubGlobal('WebAssembly', undefined)
    try {
      const fallback = rowSampler(2147483647)
      for (const n of [3, 32768, 32769, 65536, 65537, 17]) {
        const actual = new Uint32Array(n),
          expected = new Uint32Array(n)
        draw(actual)
        fallback(expected)
        expect(actual.every((v, i) => v === expected[i])).toBe(true)
      }
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('fits a large resampled design with WebAssembly and matches the fallback through retries', () => {
    const n = 16385
    const columns = [0, 1, 2, 3].map((j) =>
      Float64Array.from({ length: n }, (_, i) => (j === 0 ? Number(i < 3) : Math.sin(i * j) + 1e8)),
    )
    const job = {
      groups: [columns],
      ...mediationPaths(2, 0, false),
      serial: false,
      nM: 2,
      B: 100,
      seed: 42,
    }
    const instances = vi.spyOn(runtime, 'wasm')
    try {
      const result = multiple(job)
      expect(instances).toHaveReturnedWith(
        expect.objectContaining({ sample: expect.any(Function) }),
      )
      expect(instances).toHaveReturnedWith(expect.objectContaining({ qr: expect.any(Function) }))
      expect(result.attempts[0]).toBeGreaterThan(job.B)
      vi.stubGlobal('WebAssembly', undefined)
      expect(multiple(job)).toEqual(result)
    } finally {
      vi.unstubAllGlobals()
      instances.mockRestore()
    }
  })
  it('preserves paths, retry counts and intervals without WebAssembly', () => {
    const [x, a, b, y, z] = (['x', 'a', 'b', 'y', 'z'] as const).map((key) =>
      sample.map((row) => row[key]),
    )
    const options = { bootstrap: 100, seed: 17 }
    const run = () => [
      mediation(x, a, y, options),
      multipleMediation(x, [a, b], y, {
        ...options,
        group: sample.map((r) => r.g),
        serial: true,
        controls: [z],
      }),
      moderatedMediation(x, a, y, z, options),
    ]
    const accelerated = run()
    vi.stubGlobal('WebAssembly', undefined)
    try {
      expect(run()).toEqual(accelerated)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('同一任务内继续 R 的抽样序列，重启后复现', () => {
    const idx = new Uint32Array(240)
    const draw = rowSampler(42)
    draw(idx)
    expect(Array.from(idx.slice(0, 10))).toEqual([48, 228, 64, 152, 73, 227, 145, 121, 48, 127])
    const first = idx.slice()
    draw(idx)
    expect(idx).not.toEqual(first)
    rowSampler(42)(idx)
    expect(idx).toEqual(first)
  })
  it('两组估计和组间 Bootstrap 差值保持抽样配对，路径方向与量纲一致', () => {
    const group = (['x', 'a', 'b', 'y', 'z'] as const).map((key) =>
      Float64Array.from(sample, (r) => r[key]),
    )
    const job = {
      groups: [group, group],
      ...mediationPaths(2, 1, true),
      serial: true,
      nM: 2,
      B: 200,
      seed: 0,
    }
    const result = multiple(job)
    expect(result.attempts).toEqual([200, 200])
    for (const [point, se, low, high] of result.differences[1][0]) {
      expect(point).toBe(0)
      expect(se).toBeGreaterThan(0)
      expect(low).toBeLessThan(0)
      expect(high).toBeGreaterThan(0)
    }
    const other = multiple({
      ...job,
      groups: [group.map((col, i) => col.map((v) => v * (i === 0 ? 0.001 : 1) + 500))],
    })
    result.estimates[0].forEach((row, i) => expect(other.estimates[0][i][4]).toBeCloseTo(row[4], 8))
    expect(other.estimates[0].at(-1)?.[0]).toBeCloseTo(
      (result.estimates[0].at(-1)?.[0] ?? 0) * 1000,
      5,
    )
  })
})
