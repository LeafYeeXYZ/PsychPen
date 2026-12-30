import { expect, it, vi } from 'vite-plus/test'

import { withGpu } from '../src/lib/calculates/gpu'
import { multilevelDesign, longitudinalDesign } from '../src/lib/calculates/mixedDesign'
import { profileInput } from '../src/lib/calculates/profileReport'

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

it('preserves all rows when preparing a large profile sample', () => {
  const rows = Array.from({ length: 50001 }, (_, i) => ({ x: i % 7, y: i % 17 }))
  const job = profileInput(rows, {
    variables: ['x', 'y'],
    maxClasses: 1,
    starts: 5,
    seed: 123,
    scale: 'z',
    variance: 'equal',
  })
  expect(job.indices).toHaveLength(rows.length)
  expect(job.columns.map((col) => col.length)).toEqual([rows.length, rows.length])
  expect(job.columns[0].every((v, i) => v === rows[i].x)).toBe(true)
  expect(job.columns[1].every((v, i) => v === rows[i].y)).toBe(true)
})

it('prepares multilevel and longitudinal designs above the old row limits', () => {
  const rows = Array.from({ length: 500010 }, (_, i) => ({
    id: Math.floor(i / 5),
    time: i % 5,
    y: i,
  }))
  const hlm = multilevelDesign(rows, { cluster: 'id', y: 'y' })
  const lmm = longitudinalDesign(rows, { subject: 'id', time: 'time', y: 'y' })
  for (const design of [hlm, lmm]) {
    expect(design.ids).toHaveLength(rows.length)
    expect(design.outcome).toHaveLength(rows.length)
    expect(design.ids.every((id, i) => id === rows[i].id)).toBe(true)
    expect(design.outcome.every((value, i) => value === rows[i].y)).toBe(true)
  }
  expect(hlm.terms).toHaveLength(0)
  expect(lmm.terms).toHaveLength(1)
  expect(lmm.terms[0].values).toHaveLength(rows.length)
  expect(lmm.terms[0].values.every((time, i) => time === rows[i].time)).toBe(true)
}, 15000)
