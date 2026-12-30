import { describe, expect, it } from 'vite-plus/test'

import { powerReport, type PowerOptions } from '../src/lib/calculates/power'

const signal = new AbortController().signal
const base: PowerOptions = {
  kind: 'independent',
  mode: 'size',
  alpha: 0.05,
  target: 0.8,
  effect: 0.5,
  groups: 3,
  predictors: 4,
  tested: 1,
  loss: 10,
}

describe('检验力与样本量', () => {
  it('无需数据，支持取消后复算', async () => {
    const controller = new AbortController()
    const job = powerReport([], base, controller.signal)
    controller.abort()
    await expect(job).rejects.toBe(controller.signal.reason)
    await expect(powerReport([], base, controller.signal)).rejects.toBe(controller.signal.reason)
    const report = await powerReport([], base, signal)
    expect(report).toContain('| 0.5 | 2 | 64 | 128 | 0.80146 |')
    expect(report).toContain('144 人')
  })
})
