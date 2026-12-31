import assert from 'node:assert/strict'

import { expect, it, vi } from 'vite-plus/test'

import { factorialAnova } from '../src/anova.ts'
import { manova } from '../src/core/anova/manova.ts'
import { gramKernel, qrKernel } from '../src/core/kernels.ts'
import { project } from '../src/core/qr.ts'
import * as runtime from '../src/core/wasm.ts'
import { hierarchicalRegression, linearRegression, stepwiseRegression } from '../src/regression.ts'

function sample(n: number, count: number) {
  let seed = 175
  return Array.from({ length: count }, () =>
    Array.from({ length: n }, () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }),
  )
}

async function compare<T>(run: () => T | Promise<T>, ...kernels: string[]) {
  const load = vi.spyOn(runtime, 'wasm')
  try {
    const fit = await run()
    for (const kernel of kernels)
      expect(load.mock.calls.some(([key], i) => key === kernel && load.mock.results[i].value)).toBe(
        true,
      )
    vi.stubGlobal('WebAssembly', undefined)
    assert.deepStrictEqual(fit, await run())
    return fit
  } finally {
    vi.unstubAllGlobals()
    load.mockRestore()
  }
}

it('preserves rank failure and cancellation between QR reflectors', async () => {
  const columns = sample(109, 103).map((c) => new Float64Array(c))
  columns[99].set(columns[10])
  const run = async () => {
    let seen = 0
    const x = columns.map((c) => c.slice())
    const ok = await project(x, 101, () => {
      seen++
      return Promise.resolve()
    })
    return { seen, ok, x }
  }
  const { seen, ok } = await compare(run, qrKernel)
  expect(ok).toBe(false)
  expect(seen).toBe(99)
  let count = 0
  await expect(
    project(columns, 101, () => {
      if (++count === 8) throw Error('stop')
      return Promise.resolve()
    }),
  ).rejects.toThrow('stop')
  expect(count).toBe(8)
})

it('uses QR for a large factorial interaction', async () => {
  const [y] = sample(441, 1)
  const a = y.map((_, i) => i % 11),
    b = y.map((_, i) => Math.floor(i / 11) % 10)
  await compare(() => factorialAnova(y, { a, b }), qrKernel)
})

it('preserves all MANCOVA results through QR and residual cross-products', async () => {
  const columns = sample(6001, 20)
  const groups = columns[0].map((_, i) => i % 4)
  await compare(
    () => manova(groups, 4, columns.slice(0, 9), columns.slice(9), () => Promise.resolve()),
    qrKernel,
    gramKernel,
  )
})

it('shares standardized columns without changing estimates, model selection or predictions', async () => {
  const [noise, ...columns] = sample(6203, 13)
  const y = noise.map(
    (v, i) => v + 0.1 * columns[4][i] + 0.5 * columns[10][i] - 0.25 * columns[2][i],
  )
  columns[10] = columns[10].map((x) => x + 2 ** 30)
  const blocks = await compare(
    () => hierarchicalRegression([columns.slice(0, 1), columns.slice(1, 4), columns.slice(4)], y),
    gramKernel,
  )
  for (const [j, k] of [1, 4, 12].entries()) {
    const single = linearRegression(columns.slice(0, k), y)
    assert.deepStrictEqual(blocks.models[j], single)
    expect(blocks.models[j].calc(columns.slice(0, k).map((c) => c[1]))).toBe(
      single.calc(columns.slice(0, k).map((c) => c[1])),
    )
  }
  for (const method of ['forward', 'backward', 'both'] as const) {
    const selected = await compare(() => stepwiseRegression(columns, y, method), gramKernel)
    const single = linearRegression(
      selected.selectedVariables.map((j) => columns[j]),
      y,
    )
    expect(selected.coefficients).toEqual(single.coefficients)
    expect(selected.SSe).toBe(single.SSe)
  }
})
