import { expect, it } from 'vite-plus/test'

import { intervals, tAxis, valueAxis } from '../src/lib/calculates/sampling'
it('按区间中心显示坐标，窄区间仍保留不同的边界', () => {
  expect(intervals(tAxis)[10]).toMatchObject({ label: '0', range: '[-0.2, 0.2)' })
  expect(intervals(valueAxis(30, 2))[10].range).toBe('[29.5, 30.5)')
  expect(new Set(intervals(valueAxis(1e5, 1e-6)).map((r) => r.label)).size).toBe(21)
})
