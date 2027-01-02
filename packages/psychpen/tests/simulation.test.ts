import { describe, expect, it } from 'vite-plus/test'

import {
  samplingSimulation,
  type SamplingOptions,
  type SamplingPopulation,
} from '../src/descriptive'

const normal = { kind: 'normal', mean: -2, std: 1.5 } as const
const proportion = { kind: 'proportion', p: 0.2 } as const
const uniform = { kind: 'uniform', min: -2, max: 4 } as const
const exponential = { kind: 'exponential', rate: 2 } as const
const binomial = { kind: 'binomial', trials: 5, p: 0.25 } as const
const reference: [SamplingPopulation, number, number, number, number][] = [
  [normal, 1.5, -2.3018158893700722, -2.0136251439336674, 0.37923733536727428],
  [uniform, Math.sqrt(3), 0.71428063528283559, 0.98867472915708365, 0.42173627690835108],
  [exponential, 0.5, 0.41420073285033499, 0.49922364230014521, 0.11937110314779187],
  [binomial, Math.sqrt(15 / 16), 1.0588235294117647, 1.2467547655245002, 0.23708753136732869],
  [proportion, 0.4, 0.17647058823529413, 0.19950882937668107, 0.096244029754217489],
]
const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)

describe('samplingSimulation', () => {
  // R: set.seed(42) per case, 17 x 503 column-major draws. rnorm, runif,
  // qexp(runif(...)), and qbinom(runif(...)); compare colMeans and their SD.
  it.each(reference)(
    'matches R and preserves the stream across batches for %o',
    (population, sd, last, mean, se) => {
      const options = { population, n: 17 }
      const draw = samplingSimulation(options)
      const initial = draw(0)
      expect(initial.count).toBe(0)
      expect(initial.sample).toEqual([])
      expect(initial.estimate).toBeUndefined()
      expect(initial.simulatedSE).toBeUndefined()
      expect(initial.theoreticalSE).toBeCloseTo(sd / Math.sqrt(17), 13)
      const first = draw()
      expect(first.simulatedSE).toBeUndefined()
      expect(first.estimate).toBeCloseTo(sum(first.sample) / 17, 13)
      draw(401)
      const result = draw(101)
      expect(result.count).toBe(503)
      expect(result.mean).toBeCloseTo(mean, 13)
      expect(result.estimate).toBeCloseTo(last, 13)
      expect(result.simulatedSE).toBeCloseTo(se, 13)
      expect(result.coverage).toBeUndefined()
      expect(sum(result.observed.values)).toBe(17)
      expect(sum(result.means.values)).toBe(503)
      expect(sum(result.population.values)).toBeCloseTo(1, 13)
      expect(sum(first.means.values)).toBe(1)
      expect(result).toEqual(samplingSimulation(options)(503))
      expect(result.sample).not.toEqual(samplingSimulation({ ...options, seed: 43 })(503).sample)
    },
  )
  // R: t.test and prop.test(correct = FALSE) on the same columns, conf.level = .90.
  it.each([
    [normal, 441, -2.939825918838749, -1.6638058599013952],
    [proportion, 471, 0.072814466547064485, 0.36896697806902579],
  ] as const)(
    'counts all covered intervals and keeps the most recent 24 for %o',
    (population, covered, lower, upper) => {
      const options = { population, n: 17, confidence: 0.9 }
      const draw = samplingSimulation(options)
      const before = draw(0)
      expect(before.coverage).toBeUndefined()
      expect(before.covered).toBe(0)
      const result = draw(503)
      expect(result.covered).toBe(covered)
      expect(result.coverage).toBe(covered / 503)
      expect(result.intervals.length).toBe(24)
      const last = result.intervals.at(-1)
      expect(last?.lower).toBeCloseTo(lower, 13)
      expect(last?.upper).toBeCloseTo(upper, 13)
      expect(last?.estimate).toBe(result.estimate)
      const again = samplingSimulation(options)
      again(479)
      for (const interval of result.intervals) expect(again().intervals.at(-1)).toEqual(interval)
      result.intervals[0].lower = -999
      expect(draw(0).intervals[0].lower).not.toBe(-999)
    },
  )
  it('agrees with finite enumeration of the binomial distribution and the exponential CDF', () => {
    const result = samplingSimulation({ population: binomial, n: 1 })(1000)
    for (const [i, v] of [243, 405, 270, 90, 15, 1].entries())
      expect(result.population.values[i]).toBeCloseTo(v / 1024, 14)
    expect(result.observed.values[result.sample[0]]).toBe(1)
    const exp = samplingSimulation({ population: exponential, n: 1 })(0)
    expect(exp.population.values[0]).toBeCloseTo(1 - Math.exp(-0.2), 14)
    expect(exp.population.values.at(-1)).toBeCloseTo(Math.exp(-4.6), 14)
  })
  it.each([0, 1])('includes Wilson endpoints for p = %d and handles a point mass', (p) => {
    const result = samplingSimulation({ population: { ...proportion, p }, n: 1, confidence: 0.95 })(
      50,
    )
    expect(result.coverage).toBe(1)
    expect(result.theoreticalSE).toBe(0)
    expect(result.simulatedSE).toBe(0)
    const last = result.intervals.at(-1)
    expect(last?.covers).toBe(true)
    expect(p ? last?.upper : last?.lower).toBe(p)
    const z = 1.959963984540054
    expect(p ? last?.lower : last?.upper).toBeCloseTo((p ? 1 : z * z) / (1 + z * z), 13)
    const degenerate = samplingSimulation({ population: { ...binomial, trials: 100, p }, n: 1000 })(
      5,
    )
    expect(degenerate.mean).toBe(100 * p)
    expect(Math.max(...degenerate.population.values)).toBe(1)
  })
  it('checks the mean interval independently using the Cauchy quantile at df = 1', () => {
    const result = samplingSimulation({ population: normal, n: 2, confidence: 0.5 })()
    const [x, y] = result.sample
    expect(result.intervals[0].lower).toBeCloseTo(Math.min(x, y), 14)
    expect(result.intervals[0].upper).toBeCloseTo(Math.max(x, y), 14)
  })
  it('preserves probabilities and standard errors for a narrow normal population far from zero', () => {
    const shifted = samplingSimulation({
      population: { kind: 'normal', mean: 1e5, std: 1e-4 },
      n: 30,
    })(500)
    const centered = samplingSimulation({ population: { kind: 'normal', mean: 0, std: 1 }, n: 30 })(
      500,
    )
    expect(shifted.population.values).toEqual(centered.population.values)
    expect(shifted.simulatedSE).toBeCloseTo((centered.simulatedSE ?? NaN) * 1e-4, 15)
  })
  it('rejects invalid inputs before advancing the stream', () => {
    const settings = { population: normal, n: 3 }
    const invalid: Partial<SamplingOptions>[] = [
      { n: 0 },
      { n: 1001 },
      { n: 1.5 },
      { n: 1, confidence: 0.95 },
      { confidence: 0 },
      { confidence: 1 },
      { confidence: NaN },
      { seed: -1 },
      { seed: 2147483648 },
      { population: uniform, confidence: 0.95 },
      { population: { ...normal, mean: Infinity } },
      { population: { ...normal, std: 0 } },
      { population: { ...uniform, min: 4 } },
      { population: { ...exponential, rate: NaN } },
      { population: { ...binomial, trials: 101 } },
      { population: { ...binomial, p: -1 } },
      { population: { ...proportion, p: 1.1 } },
    ]
    for (const input of invalid)
      expect(() => samplingSimulation({ ...settings, ...input })).toThrow()
    const draw = samplingSimulation(settings)
    for (const draws of [-1, 1.2, 1001, NaN]) expect(() => draw(draws)).toThrow()
    expect(draw()).toEqual(samplingSimulation(settings)())
  })
})
