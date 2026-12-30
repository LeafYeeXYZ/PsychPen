import { describe, expect, it } from 'vite-plus/test'

import {
  accumulate,
  drawTrial,
  emptySummary,
  intervals,
  tAxis,
  valueAxis,
} from '../src/lib/calculates/sampling'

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
    expect(intervals(tAxis)[10]).toMatchObject({ label: '0', range: '[-0.2, 0.2)' })
  })
  it('正常分箱区间随总体参数变化，尾部极端值也参与计数', () => {
    const population = { mean: 30, std: 2, df: 0 }
    const trials = [-200, 29.5, 30, 30.5, 500].map((value) => drawTrial(population, () => value))
    const summary = accumulate(emptySummary(), trials, population)
    expect(summary.count).toBe(5)
    expect(summary.values[0]).toBe(1)
    expect(summary.values.at(-1)).toBe(1)
    expect(summary.values[10]).toBe(2)
    expect(summary.values.reduce((total, count) => total + count, 0)).toBe(5)
    expect(intervals(valueAxis(population))[10].range).toBe('[29.5, 30.5)')
  })
})
