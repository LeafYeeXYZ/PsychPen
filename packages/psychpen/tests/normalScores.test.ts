import { expect, it, vi } from 'vite-plus/test'

import { normalKernel } from '../src/core/kernels.ts'
import { latentModel, type CfaInput } from '../src/core/latent/index.ts'
import { normalContext } from '../src/core/latent/normal.ts'
import * as runtime from '../src/core/wasm.ts'
import { numericRows } from './datasets.ts'

it('counts the saturated score contributions of observed means and covariance pairs', () => {
  const p = 5
  const patterns = [31, 27, 10, 4, 16]
  const n = patterns.length * 32
  const columns = Array.from({ length: p }, (_, j) =>
    Float64Array.from({ length: n }, (_value, i) => {
      const bit = 1 << j
      if (!(patterns[i >> 5] & bit)) return NaN
      return i & bit ? 1 : -1
    }),
  )
  const ctx = normalContext(
    { data: [columns], p, ordinal: 0, n, center: [], scale: Array(p).fill(1) },
    true,
  )
  // Every pattern enumerates balanced independent signs. Each observed mean
  // and off-diagonal covariance contributes one, and variance scores vanish.
  expect(ctx.trace).toBeCloseTo(p + (p * (p - 1)) / 2, 12)
})

it('matches MLR score sums across panels, missingness patterns and equality constraints', () => {
  const items = ['N1', 'N2', 'N3', 'N4', 'N5', 'E1', 'E2', 'E3', 'E4', 'E5']
  const rows = numericRows('bfi', [...items, 'gender'])
  const groups = [1, 2].map((g) => {
    const sample = rows.filter((r) => r[items.length] === g)
    return items.map((_, j) =>
      Float64Array.from({ length: 5333 }, (_value, i) => {
        if ((j === 2 && i % 7 === 0) || (j === 9 && i % 13 === 0)) return NaN
        return sample[i % sample.length][j]
      }),
    )
  })
  const input: CfaInput = {
    kind: 'cfa',
    groups,
    sizes: [5, 5],
    estimator: 'MLR',
    fiml: true,
    compare: false,
    steps: [1, 2, 3],
  }
  const load = vi.spyOn(runtime, 'wasm')
  try {
    const result = latentModel(input)
    expect(
      load.mock.calls.some(([source], i) => source === normalKernel && load.mock.results[i].value),
    ).toBe(true)
    expect(result.steps).toHaveLength(3)
    vi.stubGlobal('WebAssembly', undefined)
    expect(result).toStrictEqual(latentModel(input))
  } finally {
    vi.unstubAllGlobals()
    load.mockRestore()
  }
})
