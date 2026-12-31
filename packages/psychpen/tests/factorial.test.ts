import { describe, expect, it } from 'vite-plus/test'

import {
  factorialAnova,
  factorialRepeatedMeasuresAnova as repeated,
  mixedAnova,
  repeatedMeasuresAnova,
  twoWayAnova,
} from '../src/anova'

const ids = Array.from({ length: 61 }, (_, i) => i)
const a = ids.map((i) => i % 2),
  b = ids.map((i) => Math.floor(i / 2) % 3),
  c = ids.map((i) => Math.floor(i / 6) % 2)
const samples = Array.from({ length: 12 }, (_, j) =>
  ids.map((i) => (13 * i * (j + 1) + j * j + 7 * i * i) % 43),
)
const y = samples[0]
const within = [
  { name: 'x', levels: [1, 2, 3] },
  { name: 'z', levels: [1, 2, 3, 4] },
]

describe('factorial ANOVA', () => {
  it('agrees with two-factor tests and is invariant to factor order and location', async () => {
    const old = await twoWayAnova(y, a, b)
    const fit = await factorialAnova(y, { a, b }, { simple: { test: ['b'], by: ['a'] } })
    for (const [i, e] of fit.main.entries()) {
      expect(e.f).toBeCloseTo(old.main[i].f, 12)
      expect(e.eta).toBeCloseTo(old.main[i].eta, 12)
    }
    expect(fit.simple[1].effect.f).toBeCloseTo(old.simple[1].test.f, 12)
    const full = await factorialAnova(y, { a, b, c }, { simple: { test: ['a', 'b'], by: ['c'] } })
    const other = await factorialAnova(
      y.map((v) => v + 2 ** 42),
      { c, b, a },
    )
    expect(full.main).toHaveLength(7)
    expect(full.simple[0].effect.df1).toBe(2)
    expect(full.simple[1].pairs).toHaveLength(15)
    for (const effect of full.main) {
      const target = other.main.find((e) => e.names.join() === effect.names.toReversed().join())
      expect(target?.f).toBeCloseTo(effect.f, 12)
      expect(effect.df2).toBe(49)
      expect(effect.errorSS).toBe(full.main[0].errorSS)
      expect(effect.mse).toBe(full.main[0].mse)
    }
  })
  it('reproduces the one-factor repeated and mixed models', async () => {
    const input = { within: within.slice(0, 1), samples: samples.slice(0, 3) }
    const old = repeatedMeasuresAnova(input.samples)
    const single = await repeated(input)
    expect(single.main[0].f).toBeCloseTo(old.f, 12)
    expect(single.main[0].sphericity?.w).toBeCloseTo(old.sphericity?.w ?? NaN, 12)
    const mixed = await mixedAnova(input.samples, a)
    const fit = await repeated({ ...input, between: { a } })
    for (const [i, e] of fit.main.entries()) expect(e.f).toBeCloseTo(mixed.main[i].f, 12)
  })
  it('uses one covariance per within term and preserves the two-level paired identity', async () => {
    const fit = await repeated(
      { samples, within, between: { a, b } },
      { simple: { test: ['a'], by: ['x', 'z'] }, marginal: ['z', 'a'] },
    )
    expect(fit.main).toHaveLength(15)
    expect(fit.marginal.means).toHaveLength(8)
    expect(fit.simple).toHaveLength(12)
    for (const { pairs, effect } of fit.simple) expect(pairs[0].t ** 2).toBeCloseTo(effect.f, 12)
    const last = fit.main.at(-1)
    expect(last?.df1).toBe(12)
    expect(last?.df2).toBe(330)
    expect(last?.corrections[2].df2).toBeCloseTo(55, 12)
    expect(last?.sphericity).toEqual(fit.main.find((v) => v.names.join() === 'x,z')?.sphericity)
    expect(last?.sphericity?.gg).not.toEqual(
      fit.main.find((v) => v.names.join() === 'z')?.sphericity?.gg,
    )
  })
  it('handles singular covariance and zero residual variance', async () => {
    const fit = await repeated({ within: within.slice(0, 1), samples: [y, y, y.map((v) => 2 * v)] })
    expect(fit.main[0].sphericity?.w).toBeNaN()
    expect(fit.main[0].sphericity?.gg).toBeCloseTo(0.5, 12)
    expect(fit.main[0].corrections[0].p).toBeGreaterThanOrEqual(0)
    const flat = await repeated({ within: within.slice(0, 1), samples: [y, y, y] })
    expect(flat.main[0].f).toBeNaN()
    expect(flat.main[0].sphericity?.p).toBeNaN()
  })
  it('rejects empty cells, mismatched grids and overlapping terms', async () => {
    await expect(factorialAnova(y, { a, b: a })).rejects.toThrow(RangeError)
    await expect(
      factorialAnova(y, { a, b }, { simple: { test: ['a'], by: ['a'] } }),
    ).rejects.toThrow(RangeError)
    await expect(repeated({ within, samples: [y, y] })).rejects.toThrow(RangeError)
    await expect(repeated({ within, samples, between: { x: a } })).rejects.toThrow(RangeError)
    await expect(
      repeated({ within: [{ name: 'a', levels: ['1', '1'] }], samples: [y, y] }),
    ).rejects.toThrow(RangeError)
    await expect(
      factorialAnova([1, 2, 3, 4], { a: [0, 0, 1, 1], b: [0, 1, 0, 1] }),
    ).rejects.toThrow(RangeError)
  })
})
