import { describe, expect, it } from 'vite-plus/test'

import { generator } from '../src/distributions'
import {
  drawT,
  power,
  tDensity,
  tTestObservation,
  tTestPower,
  type TTestDesign,
} from '../src/power'

const base: TTestDesign = { kind: 'one', number: 34, effect: 0.5, alternative: 'two', alpha: 0.05 }

describe('t-test demonstrations', () => {
  // Independent references integrate the conditional normal distribution over a chi density at 50 digits.
  it.each([
    [1, 0, 2, 1 / (5 * Math.PI)],
    [1, 2, 2, 0.19291985545270388],
    [2, -0.5, -1, 0.2745114812061797],
    [5, 2, -3, 0.00009315861606363497],
    [30, 2, 2, 0.38312305059319557],
    [33, Math.sqrt(34) / 2, 2, 0.26223542882472384],
    [126, Math.sqrt(8), 1.2, 0.10664162623987007],
    [4, 4, 0.7, 0.0024774133577551544],
    [12, 8, 4.3, 0.008019218195972136],
    [10, 0.3, 0, 0.37198663523167264],
    [100, 12, 2, 2.187776555736244e-22],
    [1e6, 2, 2, 0.39894178172434264],
    [1e6, 1e5, 1e5, 0.005641330790286431],
  ])('matches density with df=%d and noncentrality %f at %f', (df, ncp, t, expected) => {
    expect(Math.abs(tDensity(t, df, ncp) / expected - 1)).toBeLessThan(1e-12)
    expect(tDensity(-t, df, -ncp)).toBe(tDensity(t, df, ncp))
  })
  it.each([
    ['one', 34, 0.5, 'two', 0.05, 33, 2.034515297449339, 0.807777501279274],
    ['independent', 64, 0.5, 'one', 0.05, 126, 1.657036981990713, 0.8786641914041015],
    ['paired', 13, 2 / Math.sqrt(13), 'one', 0.05, 12, 1.78228755564932, 0.5951065812552886],
    ['one', 10, 2, 'two', 0.05, 9, 2.2621571627982053, 0.9998419874351885],
    ['paired', 17, 2 / Math.sqrt(17), 'one', 0.7, 16, -0.5350104529013078, 0.9940620096028495],
  ] as const)(
    'shares the %s design at n=%d with the calculator',
    async (kind, number, effect, alternative, alpha, df, critical, expected) => {
      const design = { kind, number, effect, alternative, alpha }
      const result = tTestPower(design)
      expect(result.df).toBe(df)
      expect(Math.abs(result.critical - critical)).toBeLessThan(1e-12)
      expect(Math.abs(result.power - expected)).toBeLessThan(1e-12)
      expect(Math.abs(result.beta - (1 - expected))).toBeLessThan(1e-12)
      expect(result.power).toBe((await power({ ...design, mode: 'power' })).power)
      const boundary = tTestObservation(design, result.critical)
      expect(boundary.reject).toBe(true)
      expect(boundary.p).toBeCloseTo(alpha, 12)
    },
  )
  it('preserves the signed p value, non-rejection tail and zero effect', () => {
    expect(tTestObservation({ ...base, alternative: 'one' }, -1.5).p).toBeCloseTo(
      0.9284390669737178,
      13,
    )
    expect(tTestObservation(base, -1.5)).toEqual(tTestObservation(base, 1.5))
    expect(tTestObservation({ ...base, alternative: 'one' }, 0)).toEqual({ reject: false, p: 0.5 })
    expect(tTestPower({ ...base, effect: 0 })).toMatchObject({ power: 0.05, beta: 0.95, ncp: 0 })
    expect(
      Math.abs(tTestPower({ ...base, number: 100, effect: 1 }).beta / 1.0076064709569128e-15 - 1),
    ).toBeLessThan(1e-12)
  })
  it('draws from the central and noncentral reference distributions', () => {
    const { df, critical, ncp, power: target } = tTestPower(base)
    for (const delta of [0, ncp]) {
      const random = generator(91)
      let rejected = 0
      for (let i = 0; i < 20000; i++) if (Math.abs(drawT(df, delta, random)) >= critical) rejected++
      expect(Math.abs(rejected / 20000 - (delta ? target : base.alpha))).toBeLessThan(0.012)
    }
  })
  it('rejects invalid parameters and draws', () => {
    for (const changes of [
      { effect: -1 },
      { number: 1 },
      { number: 2.3 },
      { alpha: 1 },
      { alpha: NaN },
    ])
      expect(() => tTestPower({ ...base, ...changes })).toThrow()
    expect(() => tTestObservation(base, Infinity)).toThrow()
    expect(() => tDensity(NaN, 4)).toThrow()
    expect(() => tDensity(2, 0)).toThrow()
    expect(() => drawT(10, NaN, Math.random)).toThrow()
    expect(() => drawT(10, 0, () => 1)).toThrow()
  })
})
