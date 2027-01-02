import { describe, expect, it, vi } from 'vite-plus/test'

import { efaReport } from '../src/lib/calculates/efaReport'
import { homoReliabilityReport } from '../src/lib/calculates/reliabilityReports'

vi.mock(import('../src/lib/calculates/runFactors'), () => import('./fixtures/factors'))
const signal = new AbortController().signal

describe('原生因子分析与 Omega', () => {
  it('Omega 按整行输入题目矩阵', async () => {
    const items = Array.from({ length: 150 }, (_, i) => {
      const f = Math.sin(i * 0.37)
      return {
        a: f + Math.cos(i * 0.57),
        b: f + Math.sin(i * 0.67),
        c: f + Math.cos(i * 0.83),
        d: f + Math.sin(i * 0.91),
      }
    })
    const result = await homoReliabilityReport(
      items,
      { variables: ['a', 'b', 'c', 'd'], calculateOmega: true, manualNFactors: 1 },
      signal,
    )
    expect(result.report).toMatch(/150 \| <i>\.\d+<\/i> \| <i>\.(79|80|81)\d<\/i>/)
  })
  const variables = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']
  let state = 21
  function noise() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296 - 0.5
  }
  const sample = Array.from({ length: 480 }, (_, i) => {
    const x = noise(),
      z = noise(),
      a = 0.85 * x + 0.25 * z + noise(),
      b = 0.5 * a + 0.45 * x + noise(),
      y = 0.6 * b + 0.5 * a - 0.3 * x + noise()
    const items = Object.fromEntries(variables.map((v, j) => [v, (j < 3 ? a : b) + noise()]))
    return { x, y, z, a, b, g: i % 2, ...items }
  })
  it('EFA 提取、旋转、模型比较与多分相关均可运行', async () => {
    const options = {
      variables,
      ordinal: false,
      extraction: 'ml' as const,
      rotation: 'geominQ' as const,
      factors: 2,
      compare: [1],
      iterations: 25,
      seed: 42,
    }
    const first = await efaReport(sample, options, signal)
    expect(first.chart.series[0].data).toHaveLength(6)
    expect(first.report).toContain('结构矩阵')
    expect(first.report).toContain('因子相关')
    expect(first.report).not.toMatch(/NaN|undefined/)
    const ordered = sample.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [
          k,
          Number(v > -0.25) + Number(v > 0) + Number(v > 0.25),
        ]),
      ),
    )
    const fit = await efaReport(
      ordered,
      { ...options, ordinal: true, extraction: 'minres' },
      signal,
    )
    expect(fit.report).toContain('多分相关')
    expect(fit.chart.series[1].data).toHaveLength(6)
  })
})
