import { describe, it, expect } from 'vite-plus/test'

import { multiple } from '../src/core/mediation/multiple'
import { mediationPaths } from '../src/core/mediation/paths'
import { rowSampler } from '../src/core/mediation/sample'

const sample = Array.from({ length: 160 }, (_, i) => {
  const x = Math.sin(i * 0.73),
    z = Math.cos(i * 0.31)
  const a = 0.85 * x + 0.25 * z + Math.cos(i * 0.4),
    b = 0.5 * a + 0.45 * x + Math.sin(i * 0.27)
  return { x, z, a, b, y: 0.6 * b + 0.5 * a - 0.3 * x + Math.cos(i * 0.7), g: i % 2 }
})
describe('多重中介的整行重抽样', () => {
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
