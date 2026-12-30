import {
  boxSummary,
  densityCurve,
  histogram,
  likertSummary,
  meanError,
  quantilePairs,
} from 'psychpen/descriptive'
import { fitTrend, LinearRegressionOne } from 'psychpen/regression'
import { describe, expect, it } from 'vite-plus/test'

describe('绘图统计量', () => {
  it('单人不产生误差棒，SD、SE 和均值 95% CI 分别计算', () => {
    expect(meanError(1, undefined, 'ci')).toBeUndefined()
    expect(meanError(4, 6, 2)).toBe(12)
    expect(() => meanError(2.4, 4, 'se')).toThrow()
    expect(() => meanError(4, -1, 'se')).toThrow()
    expect(() => meanError(4, 1, -1)).toThrow()
    expect(meanError(4, 6, 'se')).toBe(3)
    expect(meanError(4, 6, 'ci')).toBeCloseTo(9.547338916, 6)
    expect(boxSummary([1, 1, 1, 1, 1, 20]).outliers).toEqual([20])
  })
  it('等宽分箱包含末端边界，密度面积为 1', () => {
    const bins = histogram([0, 1, 2, 3, 4], { bins: 2 })
    expect(bins.map((b) => b.count)).toEqual([2, 3])
    expect(bins.reduce((s, b) => s + (b.upper - b.lower) * b.density, 0)).toBeCloseTo(1)
    expect(histogram([3, 3, 3])[0].count).toBe(3)
    expect(histogram([0, 0.1, 0.2, 0.3, 0.4], { width: 0.1 }).map((b) => b.count)).toEqual([
      1, 1, 1, 2,
    ])
    const outlierCurve = densityCurve([0, 1, 2, 3, 4, 5, 6, 7, 8, 10000])
    expect(Math.max(...outlierCurve.points.map((v) => v[1]))).toBeGreaterThan(0.08)
    expect(() => histogram([0, 1], { width: 0.0001 })).toThrow()
    expect(() => histogram([1, 2], { width: 1, bins: 2 })).toThrow()
    const { points } = densityCurve([1, 2, 3, 4, 5])
    const area = points
      .slice(1)
      .reduce((s, [x, y], i) => s + ((x - points[i][0]) * (y + points[i][1])) / 2, 0)
    expect(area).toBeCloseTo(1, 2)
    expect(() => densityCurve([1, 1])).toThrow()
  })
  it('李克特中点平分，偶数等级在等级之间分开', () => {
    const odd = likertSummary([1, 2, 2, 3], 1, 3)
    expect(odd[1]).toMatchObject({ from: -0.25, to: 0.25, count: 2 })
    expect(likertSummary([0, 0, 1], 0, 2)[0].to).toBe(0)
    expect(() => likertSummary([1, 2, 2.1])).toThrow()
  })
  it('标准正态分位数与线性均值响应区间', () => {
    const qq = quantilePairs(null, [1, 2, 3, 4, 5], 5, false)
    expect(qq.reference[0][0]).toBeCloseTo(-0.67448975, 6)
    expect(qq.points[2][1]).toBe(3)
    const regression = new LinearRegressionOne([1, 2, 3, 4], [2, 3, 5, 8])
    expect(regression.slopeInterval()?.[1]).toBeCloseTo(2 + 4.30265273 * Math.sqrt(0.1), 6)
    expect(regression.slopeInterval(0.01)?.[0]).toBeLessThan(regression.slopeInterval()?.[0] ?? 0)
    expect(() => regression.slopeInterval(1)).toThrow()
    expect(new LinearRegressionOne([1, 2, 3], [2, 4, 6]).slopeInterval()).toBeUndefined()
    const fit = fitTrend([1, 2, 3, 4], [2, 3, 5, 8])
    expect(fit.predict(2.5)).toBeCloseTo(4.5)
    const band = fit.interval(2.5)
    expect(band?.[1]).toBeCloseTo(4.5 + 4.30265273 / Math.sqrt(8), 6)
    expect(fitTrend([1, 2], [1, 3]).interval(1)).toBeUndefined()
  })
})
