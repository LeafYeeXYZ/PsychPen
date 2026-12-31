import { expect, it, vi } from 'vite-plus/test'

import {
  acceleratedGram,
  correlation,
  eigenInPlace,
  matrix,
  multiply,
  symmetric,
} from '../src/core/matrix.ts'
import { centeredProduct } from '../src/core/moments.ts'
import * as runtime from '../src/core/wasm.ts'

function compare<T>(kernel: string, run: () => T) {
  const load = vi.spyOn(runtime, 'wasm')
  try {
    const accelerated = run()
    expect(load.mock.results[0]?.value).toHaveProperty(kernel)
    vi.stubGlobal('WebAssembly', undefined)
    expect(run()).toEqual(accelerated)
    return accelerated
  } finally {
    vi.unstubAllGlobals()
    load.mockRestore()
  }
}

it('preserves Jacobi rotations and eigenvector order for odd and even dimensions', () => {
  for (const n of [24, 25]) {
    const input = symmetric(n, (i, j) => (i === j ? 2 : i === j + 1 ? -1 : 0))
    const { result } = compare('jacobi', () => {
      const a = input.map((row) => row.slice())
      return { a, result: eigenInPlace(a) }
    })
    // The discrete Dirichlet Laplacian has an explicit eigensystem.
    for (const [j, value] of result.values.entries()) {
      const theta = (Math.PI * (n - j)) / (n + 1)
      expect(Math.abs(value - (2 - 2 * Math.cos(theta)))).toBeLessThan(1e-12)
      const sign = Math.sign(result.vectors[0][j])
      for (let i = 0; i < n; i++) {
        const expected = sign * Math.sqrt(2 / (n + 1)) * Math.sin((i + 1) * theta)
        expect(Math.abs(result.vectors[i][j] - expected)).toBeLessThan(1e-12)
      }
    }
  }
})

it('preserves each inner product with odd strides, cancellation and structural zeros', () => {
  const a = matrix(101, 97, (i, j) => ((i + j) % 4 ? Math.sin(i + 2 * j) : 0))
  const b = matrix(97, 91, (i, j) => Math.cos(3 * i + j))
  compare('product', () => multiply(a, b))
})

it('retains raw and centered products across a partial block and a final unpaired column', () => {
  const cols = Array.from({ length: 21 }, (_, j) =>
    Float64Array.from({ length: 1283 }, (_x, i) => Math.sin(i + (j * i) / 11)),
  )
  const packed = acceleratedGram(cols)
  expect(packed).toBeDefined()
  for (const [i, x] of cols.entries()) {
    for (let j = 0; j <= i; j++) {
      expect(packed?.[(i * (i + 1)) / 2 + j]).toBe(centeredProduct(x, cols[j], 0, 0, 0, 0))
    }
  }
  cols[0] = cols[0].map((v) => v * 1e250)
  cols[1] = cols[1].map((v) => v * 1e-250)
  cols[2] = cols[2].map((v) => v + 1e12)
  compare('gram', () => correlation(cols))
})
