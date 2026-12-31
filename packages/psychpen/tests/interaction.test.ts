import { fitLatentInteraction } from 'psychpen/sem'
import { expect, it } from 'vite-plus/test'

import { interactionVariables } from '../src/core/latent/interaction.ts'
import reference from './precision/interaction.json'

const factors = { X: ['x1', 'x2', 'x3'], W: ['w1', 'w2', 'w3'] }
const options = { predictor: 'X', moderator: 'W', outcome: 'y', factors }

// Enumerating independent signs makes all second and fourth moments exact.
function design(second: boolean, length = second ? 8192 : 1024) {
  return Array.from({ length }, (_, i) => {
    const sign = (k: number) => (i & (1 << k) ? 1 : -1)
    const x = sign(0),
      w = sign(1),
      m = 0.5 * x + 0.25 * w + (second ? 0 : 0.5 * x * w) + 0.75 * sign(2),
      y = 0.5 * m + 0.25 * x + 0.25 * w + (second ? 0.5 * m * w : 0) + 0.75 * sign(3)
    return {
      x1: x + 0.5 * sign(4),
      x2: 0.75 * x + 0.5 * sign(5),
      x3: 1.25 * x + 0.5 * sign(6),
      w1: w + 0.5 * sign(7),
      w2: w + 0.5 * sign(8),
      w3: w + 0.5 * sign(9),
      m1: m + 0.5 * sign(10),
      m2: m + 0.5 * sign(11),
      m3: m + 0.5 * sign(12),
      m,
      y,
    }
  })
}

for (const stage of ['first', 'second'] as const) {
  const second = stage === 'second'
  const rows = design(second)
  for (const estimator of ['ML', 'MLR'] as const)
    it(`matches exact ${stage}-stage slopes, indirect effects and joint ${estimator} uncertainty`, () => {
      const values = [-0.5, 0, 1.25]
      const { model, interaction, probes, index, products } = fitLatentInteraction(rows, {
        ...options,
        estimator,
        factors: second ? { ...factors, M: ['m1', 'm2', 'm3'] } : factors,
        mediator: second ? 'M' : 'm',
        stage,
        values,
      })
      expect(model.fit.df).toBe(second ? 56 : 37)
      expect(model.fit.srmr).toBeLessThan(1e-12)
      expect(model.maxGradient).toBeLessThan(1e-12)
      expect(products.map((pair) => pair.first)).toEqual(second ? ['m1', 'm2', 'm3'] : factors.X)
      expect(products.map((pair) => pair.second)).toEqual(factors.W)
      expect(probes.map((probe) => probe.value)).toEqual(values)
      const effects = [
        interaction,
        index,
        ...probes.flatMap(({ slope, indirect }) => [slope, indirect]),
      ]
      for (const [i, term] of effects.entries()) {
        if (!term) throw new Error('Missing moderated effect')
        const { estimate, se, z, p, lower, upper } = term
        const actual = [estimate, se, z, p, lower, upper]
        const target = reference[stage][estimator][i]
        for (const [j, expected] of target.entries()) {
          const error = Math.abs(actual[j] - expected)
          expect(error / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(1e-12)
        }
        if (target[3] === 0) expect(p).toBe(0)
        // The two-sided p doubles a rounded one-sided tail in the subnormal range.
        else if (Math.abs(p - target[3]) > Number.MIN_VALUE)
          expect(Math.abs(Math.log(p) - Math.log(target[3]))).toBeLessThanOrEqual(
            1e-12 * Math.abs(Math.log(target[3])),
          )
      }
    })
}

it('centers the matched products on complete rows and probes the direct interaction in marker units', () => {
  const rows = design(false)
  const settings = { ...options, outcome: 'm' }
  const result = fitLatentInteraction(rows, settings)
  const shifted = rows.map((row) => ({ ...row, x2: row.x2 - 2 ** 36, w1: row.w1 + 2 ** 38 }))
  const extra = { ...rows[0], m: null, x1: 1e6 }
  expect(fitLatentInteraction([...shifted, extra], settings)).toEqual(result)
  expect(result.model.estimator).toBe('MLR')
  expect(result.index).toBeUndefined()
  expect(result.probes.map(({ value }) => value)).toEqual([-1, 0, 1])
  for (const { value, slope, indirect } of result.probes) {
    expect(Math.abs(slope.estimate - (0.5 + 0.5 * value))).toBeLessThan(1e-12)
    expect(indirect).toBeUndefined()
  }
})

it('recovers moderated mediation when both mediator and outcome are latent', () => {
  const rows = design(false, 8192).map((row) => {
    const { m, m1, m2, m3, y } = row
    return {
      ...row,
      y1: y + 2 * (m1 - m) * (m2 - m),
      y2: y + 2 * (m1 - m) * (m3 - m),
      y3: y + 2 * (m2 - m) * (m3 - m),
    }
  })
  const { model, index } = fitLatentInteraction(rows, {
    ...options,
    factors: { ...factors, M: ['m1', 'm2', 'm3'], Y: ['y1', 'y2', 'y3'] },
    mediator: 'M',
    outcome: 'Y',
  })
  expect(model.fit.srmr).toBeLessThan(1e-12)
  expect(Math.abs(Number(index?.estimate) - 0.25)).toBeLessThan(1e-12)
})

it('rejects non-matched or overlapping items, invalid roles, probes and unsupported estimators', () => {
  for (const edit of [
    { factors: { ...factors, X: ['x1', 'x2'] } },
    { factors: { ...factors, W: [...factors.W, 'w4'] } },
    { factors: { ...factors, W: ['w1', 'x1', 'w3'] } },
    { predictor: 'x1' },
    { moderator: 'X' },
    { outcome: 'x2' },
    { stage: 'first' },
    { mediator: 'm', stage: 'second' },
    { stage: 'both', mediator: 'm' },
    { values: [1, Infinity] },
    { values: [] },
    { values: [1, 1] },
    { estimator: 'WLSMV' },
    { group: 'g' },
  ]) {
    // @ts-expect-error The JSON options include unknown stages and unsupported estimators.
    expect(() => interactionVariables({ ...options, ...edit })).toThrow()
  }
  const noVariation = design(false).map((row, i) => ({ ...row, x1: i % 2, w1: i % 2 }))
  expect(() => fitLatentInteraction(noVariation, options)).toThrow(RangeError)
})
