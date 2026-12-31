import { expect, it, vi } from 'vite-plus/test'

import { logitKernel } from '../src/core/kernels.ts'
import * as runtime from '../src/core/wasm.ts'
import { logisticRegression } from '../src/logistic.ts'
import { numericRows } from './datasets.ts'

const keys = ['A1', 'A2', 'A3', 'A4', 'A5', 'C1', 'C2', 'C3', 'C4']
const rows = numericRows('bfi', [...keys, 'N1']).slice(0, 1759)
const columns = keys.map((_, i) => rows.map((r) => r[i]))

it.each(['binary', 'ordinal', 'multinomial'] as const)(
  'matches all %s logistic estimates with odd dimensions and a partial final block',
  async (kind) => {
    const x = kind === 'ordinal' ? columns : columns.slice(0, 8)
    const y = rows.map((r) => (kind === 'binary' ? Number(r[9] > 3) : r[9]))
    const run = () => logisticRegression(x, y, { kind })
    const load = vi.spyOn(runtime, 'wasm')
    try {
      const fit = await run()
      expect(load.mock.calls[0]?.[0]).toBe(logitKernel)
      expect(load.mock.results[0]?.value).toBeDefined()
      vi.stubGlobal('WebAssembly', undefined)
      expect(await run()).toEqual(fit)
    } finally {
      vi.unstubAllGlobals()
      load.mockRestore()
    }
  },
)

it('recovers the same odds ratios in nine balanced strata', async () => {
  // Within each stratum the two groups have counts (40,20,20) and (20,20,40).
  const y = Array.from({ length: 9 * 160 }, (_, i) => {
    const r = i % 160
    return r < 80 ? Number(r >= 40) + Number(r >= 60) : Number(r >= 100) + Number(r >= 120)
  })
  const group = y.map((_, i) => Number(i % 160 >= 80))
  const strata = Array.from({ length: 8 }, (_, j) =>
    y.map((_v, i) => Number(Math.floor(i / 160) === j)),
  )
  const x = [group, ...strata]
  const binary = await logisticRegression(
    x,
    y.map((v) => Number(v > 0)),
  )
  const ordinal = await logisticRegression(x, y, { kind: 'ordinal' })
  const multi = await logisticRegression(x, y, { kind: 'multinomial' })
  expect(binary.coefficients[1].oddsRatio).toBeCloseTo(3, 12)
  expect(ordinal.coefficients[0].oddsRatio).toBeCloseTo(3, 12)
  expect(multi.coefficients[1].oddsRatio).toBeCloseTo(2, 12)
  expect(multi.coefficients[11].oddsRatio).toBeCloseTo(4, 12)
})
