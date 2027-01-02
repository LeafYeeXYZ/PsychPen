import { afterEach, expect, it, vi } from 'vite-plus/test'

import { simpleTask } from '../src/core/mediation/bootstrap'
import { processor } from '../src/core/parallel/processor'
import { mediation } from '../src/mediation'

afterEach(() => vi.unstubAllGlobals())

it('keeps exact zero at either end of a discrete percentile interval', () => {
  const x = [4, 5, 4, 2, 3, 2, 4, 2, 2, 4, 4, 1, 4, 3, 1, 1, 1, 2]
  const m = [3, 4, 4, 2, 2, 2, 4, 1, 1, 4, 5, 2, 5, 4, 1, 1, 1, 2]
  const y = [5, 3, 5, 1, 3, 1, 4, 2, 1, 3, 5, 3, 5, 3, 1, 2, 2, 2]
  // Integer cross-products give 116 negative draws and 10 zeros. Ranks 125 and 126 are zero.
  const run = (sign: number, shift: number) =>
    mediation(
      x,
      m,
      y.map((v) => sign * v + shift),
      { seed: 2026, bootstrap: 5000 },
    ).intervals
  const matrix = () => [run(1, 0), run(1, 0.5), run(1, 2 ** -20), run(-1, 2 ** -20)]
  const result = matrix()
  for (const interval of result.slice(0, -1)) {
    expect(interval?.ab[0]).toBe(0)
    expect(interval?.ab[1]).toBeCloseTo(1.2261444382011244, 13)
  }
  expect(result.at(-1)?.ab[1]).toBe(0)
  vi.stubGlobal('WebAssembly', undefined)
  expect(matrix()).toEqual(result)
})

it('preserves small nonzero effects in both local draws and worker batches', () => {
  const x = [1, -1, 1, -1]
  const z = [1, 1, -1, -1]
  const m = x.map((v, i) => v + z[i])
  const rows = Uint32Array.of(0, 1, 2, 3)
  for (const slope of [0, 2 ** -51, -(2 ** -51)]) {
    // X, Z and XZ are orthogonal, so a = 1, b = slope, and c = 1.
    const y = x.map((v, i) => v + 0.5 * v * z[i] + slope * z[i])
    const columns = [x, m, y]
    const expected = [1, slope, 1, 1 - slope, slope]
    expect(simpleTask(columns).evaluate(rows)).toEqual(expected)
    const output = processor()({ model: { kind: 'simple', columns }, input: rows.buffer })
    expect(output).toEqual(new Float64Array(expected))
  }
})
