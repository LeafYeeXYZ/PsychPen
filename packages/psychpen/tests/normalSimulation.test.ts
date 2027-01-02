import { describe, expect, it } from 'vite-plus/test'

import { accumulate, drawTrial, emptySummary } from '../src/core/normalSimulation'
import { normalSimulation } from '../src/distributions'

describe('分布演示', () => {
  it('同一批样本同时提供均值、估计标准误和 t 值', () => {
    const population = { mean: 10, std: 2, df: 1 }
    const draws = [1, 3, 1, -1]
    const draw = () => draws.shift() ?? 0
    const first = drawTrial(population, draw)
    const second = drawTrial(population, draw)
    expect(first).toEqual({ value: 14, sem: 2, t: 2 })
    expect(second).toEqual({ value: 10, sem: 2, t: 0 })
    const one = accumulate(emptySummary(), [first], population)
    const all = accumulate(one, [second], population)
    expect(one.count).toBe(1)
    expect(all).toEqual(accumulate(emptySummary(), [first, second], population))
    expect(all.mean).toBe(12)
    expect(all.squaredDeviation).toBe(8)
    expect(all.meanSem).toBe(2)
    expect(all.scores[10]).toBe(1)
    expect(all.scores[15]).toBe(1)
    expect(all.scores).not.toEqual(all.values)
    expect(all.scores.reduce((total, count) => total + count, 0)).toBe(2)
    expect(all.values.reduce((total, count) => total + count, 0)).toBe(2)
    expect(() => drawTrial(population, () => 0)).toThrow()
  })
  it('正常分箱区间随总体参数变化，尾部极端值也参与计数', () => {
    const population = { mean: 30, std: 2, df: 0 }
    const trials = [-200, 29.5, 30, 30.5, 500].map((value) =>
      drawTrial(population, () => (value - population.mean) / population.std),
    )
    const summary = accumulate(emptySummary(), trials, population)
    expect(summary.count).toBe(5)
    expect(summary.values[0]).toBe(1)
    expect(summary.values.at(-1)).toBe(1)
    expect(summary.values[10]).toBe(2)
    expect(summary.values.reduce((total, count) => total + count, 0)).toBe(5)
  })
})

// R: set.seed(42); z <- matrix(rnorm((df + 1)*100), df + 1); x <- 6 + 2*colMeans(z)
it.each([
  [0, 6.0650296312260235, 429.4320312743833, 0],
  [1, 5.945031108440764, 183.19074771042486, 1.1218173321784779],
  [30, 5.979375518333481, 13.350358117254585, 0.35658253045146432],
  [10000, 6.001172503574887, 0.041703588554384607, 0.020018795528543482],
])('R seeded normal and t summaries, df=%i', (df, mean, squares, sem) => {
  const population = { mean: 6, std: 2, df }
  const simulate = normalSimulation(population)
  const snapshot = simulate(25)
  snapshot.values.fill(0)
  const result = simulate(75)
  expect(normalSimulation(population, 42)(100)).toEqual(result)
  expect(result.mean).toBeCloseTo(mean, 13)
  expect(result.meanSem).toBeCloseTo(sem, 13)
  expect(result.sd).toBeCloseTo(Math.sqrt(squares / 99), 13)
  expect(result.theoreticalSE).toBe(2 / Math.sqrt(df + 1))
  expect(result.values.reduce((a, b) => a + b, 0)).toBe(100)
  expect(result.scores.reduce((a, b) => a + b, 0)).toBe(df ? 100 : 0)
})
it('rejects invalid simulations before consuming draws', () => {
  const population = { mean: 0, std: 1, df: 2 }
  for (const invalid of [
    { mean: NaN },
    { std: Infinity },
    { std: 0 },
    { df: 0.5 },
    { df: -1 },
    { df: 10001 },
  ]) {
    expect(() => normalSimulation({ ...population, ...invalid })).toThrow()
  }
  expect(() => normalSimulation(population, -1)).toThrow()
  const simulate = normalSimulation(population)
  for (const n of [-1, 1.5, 1001]) expect(() => simulate(n)).toThrow()
  expect(simulate()).toEqual(normalSimulation(population)())
})

it('keeps the same t values and SD under a change in location', () => {
  const pop = { mean: 0, std: 0.0001, df: 100 }
  const x = normalSimulation(pop)(100)
  const y = normalSimulation({ ...pop, mean: 100000 })(100)
  expect(x.sd).toBe(y.sd)
  expect(x.scores).toEqual(y.scores)
  expect(x.values).toEqual(y.values)
})
