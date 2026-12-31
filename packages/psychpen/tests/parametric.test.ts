import { describe, expect, it } from 'vite-plus/test'

import {
  independentZTest,
  oneSampleZTest,
  varianceRatioTest,
  varianceTest,
} from '../src/core/parametric'

const x = [1, 4, 6, 12]
const y = [3, 7, 8, 9, 3]

describe('Z tests with known population SDs', () => {
  it('matches pnorm and qnorm with nonzero null means and differences', () => {
    const a = oneSampleZTest(x, 2, { mu: 4 })
    expect(a).toMatchObject({ estimate: 5.75, se: 1, z: 1.75 })
    expect(a.p).toBeCloseTo(0.0801183137276342, 13)
    expect(a.ci[0]).toBeCloseTo(3.790036015459946, 13)
    expect(a.ci[1]).toBeCloseTo(7.709963984540053, 13)
    const b = independentZTest(x, y, 2, 3, { mu: 1 })
    expect(b.estimate).toBe(-0.25)
    expect(b.se).toBeCloseTo(Math.sqrt(2.8), 14)
    expect(b.z).toBeCloseTo(-0.747017880833996, 14)
    expect(b.p).toBeCloseTo(0.4550527675207451, 13)
    expect(b.ci[0]).toBeCloseTo(-3.529647038622228, 13)
    expect(b.ci[1]).toBeCloseTo(3.029647038622227, 13)
  })

  it('uses the requested direction for small tail probabilities and intervals', () => {
    const right = oneSampleZTest([12], 1, { alternative: 'greater', alpha: 0.025 })
    const left = oneSampleZTest([-12], 1, { alternative: 'less', alpha: 0.025 })
    expect(right.p / 1.776482112077679e-33).toBeCloseTo(1, 12)
    expect(right.p).toEqual(left.p)
    expect(right.ci[0]).toBeCloseTo(12 - 1.959963984540054, 13)
    expect(right.ci[1]).toBe(Infinity)
    expect(left.ci).toEqual([-Infinity, -right.ci[0]])
    expect(oneSampleZTest([2, 2], 1, { mu: 2 }).p).toBe(1)
  })

  it('keeps sub-ulp offsets in both tests and combines large SDs without squaring', () => {
    const origin = 2 ** 53
    const shifted = [origin, origin + 2]
    expect(oneSampleZTest(shifted, Math.SQRT2, { mu: origin }).z).toBe(1)
    expect(independentZTest(shifted, [origin], 1, 1).estimate).toBe(1)
    expect(independentZTest([1e170], [0], 1e170, 1e170).z).toBeCloseTo(Math.SQRT1_2, 14)
  })
})

describe('variance inference under normality', () => {
  it('matches pchisq and qchisq for an unknown population mean', () => {
    const a = varianceTest(x, 16)
    expect(a.df).toBe(3)
    expect(a.variance).toBeCloseTo(259 / 12, 13)
    expect(a.chiSquare).toBeCloseTo(4.046875, 14)
    expect(a.p).toBeCloseTo(0.5128935226664149, 13)
    expect(a.ci[0]).toBeCloseTo(6.926316271674265, 13)
    expect(a.ci[1]).toBeCloseTo(300.0528983427804, 11)
  })

  it('preserves both exponential tails and narrow lower-tail quantiles for df = 2', () => {
    const left = varianceTest([-1, 0, 1], 1e20, { alternative: 'less', alpha: 1e-20 })
    const right = varianceTest([-1, 0, 1], 0.01, { alternative: 'greater', alpha: 0.1 })
    expect(left.p / -Math.expm1(-1e-20)).toBeCloseTo(1, 12)
    expect(left.ci[0]).toBe(0)
    expect(left.ci[1] * -Math.log1p(-1e-20)).toBeCloseTo(1, 12)
    expect(right.p / Math.exp(-100)).toBeCloseTo(1, 12)
    expect(right.ci[0]).toBeCloseTo(-1 / Math.log(0.1), 13)
    expect(right.ci[1]).toBe(Infinity)
  })

  it('inverts the F(1, 1) lower tail without losing digits in the upper endpoint', () => {
    const fit = varianceRatioTest([2, 3], [2.1, 2.2], { alpha: 0.01 })
    // At df1 = df2 = 1 the upper endpoint is the observed ratio times cot²(πα/4).
    const upper = 1 / (2.2 - 2.1) ** 2 / Math.tan((0.01 * Math.PI) / 4) ** 2
    expect(fit.ci[1] / upper).toBeCloseTo(1, 13)
  })

  it('matches var.test with a nonunit null ratio and reverses direction when groups swap', () => {
    const a = varianceRatioTest(x, y, { ratio: 2 })
    expect(a).toMatchObject({ df1: 3, df2: 4, variance2: 8 })
    expect(a.ratio).toBeCloseTo(2.6979166666666665, 14)
    expect(a.f).toBeCloseTo(1.3489583333333333, 14)
    expect(a.p).toBeCloseTo(0.7548511812302685, 13)
    expect(a.ci[0]).toBeCloseTo(0.2703540427569811, 13)
    expect(a.ci[1]).toBeCloseTo(40.74118274374889, 12)
    const left = varianceRatioTest(x, y, { ratio: 2, alternative: 'less' })
    const right = varianceRatioTest(y, x, { ratio: 0.5, alternative: 'greater' })
    expect(left.p).toBeCloseTo(0.6225744093848657, 13)
    expect(right.p).toBeCloseTo(left.p, 13)
    expect(left.ci[0]).toBe(0)
    expect(left.ci[1]).toBeCloseTo(24.59739795407109, 12)
    expect(right.ci[0] * left.ci[1]).toBeCloseTo(1, 13)
    expect(right.ci[1]).toBe(Infinity)
  })
})

it('rejects empty, nonfinite, and invalid inputs', () => {
  for (const v of [0, -1, Infinity, NaN]) {
    expect(() => oneSampleZTest(x, v)).toThrow()
    expect(() => independentZTest(x, y, 1, v)).toThrow()
    expect(() => varianceTest(x, v)).toThrow()
    expect(() => varianceRatioTest(x, y, { ratio: v })).toThrow()
    expect(() => varianceRatioTest(x, y, { alpha: v })).toThrow()
  }
  expect(() => oneSampleZTest([], 1)).toThrow()
  expect(() => oneSampleZTest([1], 1, { mu: NaN })).toThrow()
  expect(() => independentZTest(x, [NaN], 1, 2)).toThrow()
  expect(() => varianceTest([1], 1)).toThrow()
  expect(() => varianceTest([1, 1], 1)).toThrow()
  expect(() => varianceRatioTest(x, [2, 2])).toThrow()
  expect(() => Reflect.apply(oneSampleZTest, null, [x, 1, { alternative: 'both' }])).toThrow()
})
