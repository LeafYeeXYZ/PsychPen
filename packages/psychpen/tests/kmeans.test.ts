import { kmeans1d } from 'psychpen/descriptive'
import { describe, expect, it } from 'vite-plus/test'

describe('One-dimensional k-means', () => {
  it('matches Ckmeans.1d.dp with labels starting at zero', () => {
    const x = Object.freeze([1, 100, 50, 49, 56, 10, 9, 20])
    expect(kmeans1d(x, 3)).toEqual([0, 2, 1, 1, 1, 0, 0, 0])
    expect(kmeans1d(x.toReversed(), 3)).toEqual(kmeans1d(x, 3).toReversed())
    expect(kmeans1d([1, 2, 3, 4, 5], 2)).toEqual([0, 0, 0, 1, 1])
  })

  it('weights tied observations and never splits equal values', () => {
    expect(kmeans1d([0, 4, 7], 2)).toEqual([0, 1, 1])
    expect(kmeans1d([0, 4, 7, 7, 7, 7, 7, 7, 7, 7, 7], 2)).toEqual([
      0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1,
    ])
    expect(kmeans1d([8, 8, 8], 1)).toEqual([0, 0, 0])
    expect(kmeans1d([3, -1, 3, 1, 3], 3)).toEqual([2, 0, 2, 1, 2])
  })

  it('preserves small separations after a shift or an extreme observation', () => {
    expect(kmeans1d([-1e14, 0, 1, 5, 6], 3)).toEqual([0, 1, 1, 2, 2])
    expect(
      kmeans1d(
        [0, 1, 5, 6].map((x) => x + 1e14),
        2,
      ),
    ).toEqual([0, 0, 1, 1])
    for (const scale of [1e-200, 1e200]) {
      expect(
        kmeans1d(
          [0, 1, 5, 6].map((x) => x * scale),
          2,
        ),
      ).toEqual([0, 0, 1, 1])
    }
  })

  it('rejects missing observations and impossible group counts', () => {
    for (const k of [0, -1, 1.1, 3, NaN]) expect(() => kmeans1d([1, 1, 3], k)).toThrow(RangeError)
    for (const value of [NaN, Infinity, -Infinity])
      expect(() => kmeans1d([1, value], 1)).toThrow(TypeError)
    expect(() => kmeans1d([], 1)).toThrow(RangeError)
  })

  it('matches exhaustive partitions of small samples for every group count', () => {
    for (const x of [
      [-3, -2, 1, 5, 9, 10, 11],
      [0, 1, 1, 4, 5, 7, 7, 9],
      [-2, 0, 0.2, 0.3, 0.8, 2, 4, 5],
    ]) {
      function cost(labels: number[]) {
        let sse = 0
        for (const label of new Set(labels)) {
          const values = x.filter((_, i) => labels[i] === label)
          const mean = values.reduce((a, b) => a + b, 0) / values.length
          sse += values.reduce((sum, v) => sum + (v - mean) ** 2, 0)
        }
        return sse
      }
      const best = new Map<number, number>()
      for (let mask = 0; mask < 2 ** (x.length - 1); mask++) {
        let id = 0
        const labels = x.map((value, i) =>
          i > 0 && x[i - 1] !== value && mask & (1 << (i - 1)) ? ++id : id,
        )
        best.set(id + 1, Math.min(best.get(id + 1) ?? Infinity, cost(labels)))
      }
      for (const [k, minimum] of best) {
        const labels = kmeans1d(x, k)
        expect(new Set(labels).size).toBe(k)
        expect(cost(labels)).toBeCloseTo(minimum, 12)
      }
    }
  })
})
