import { hierarchicalClustering, kMeans } from 'psychpen/clustering'
import { expect, it } from 'vite-plus/test'

const data = [
  [0, 8, 2, 10, 30, 9],
  [0, 7, 1, 9, -6, 10],
]

function close(actual: number, expected: number) {
  expect(Math.abs(actual - expected) / Math.max(1, Math.abs(expected))).toBeLessThanOrEqual(1e-12)
}

// Pairwise squared distances give the within-cluster SS without fitting any centers.
function dispersion(values: number[], ids: number[]) {
  let total = 0
  for (const a of ids) for (const b of ids) total += (values[a] - values[b]) ** 2
  return total / (2 * ids.length)
}

it('recovers the exact minimum at every point on a small elbow curve', () => {
  const original = structuredClone(data)
  for (const standardized of [true, false]) {
    const result = kMeans(data, { clusters: 3, seed: 0, standardized, compareTo: 'auto' })
    expect(result.counts).toEqual([2, 3, 1])
    expect(result.membership).toEqual([1, 2, 1, 2, 3, 2])
    expect(result.centers).toEqual([
      [1, 0.5],
      [9, 26 / 3],
      [30, -6],
    ])
    expect(result.comparison).toHaveLength(5)
    expect(result.comparison[0].silhouette).toBeNull()
    expect(result.comparison[2].silhouette).toBe(result.silhouette)
    expect(result.comparison[2].totalWithinSS).toBe(result.totalWithinSS)
    expect(result.silhouetteByCluster[2]).toBe(0)
    const n = data[0].length
    const ids = Array.from({ length: n }, (_, i) => i)
    const variances = data.map((col) => (standardized ? dispersion(col, ids) / (n - 1) : 1))
    const cost = (group: number[]) =>
      data.reduce((s, col, j) => s + dispersion(col, group) / variances[j], 0)
    const minima = Array<number>(n + 1).fill(Infinity)
    function enumerate(row: number, groups: number[][]) {
      if (row === n) {
        const total = groups.reduce((s, group) => s + cost(group), 0)
        minima[groups.length] = Math.min(minima[groups.length], total)
        return
      }
      for (const group of groups) {
        group.push(row)
        enumerate(row + 1, groups)
        group.pop()
      }
      enumerate(row + 1, [...groups, [row]])
    }
    enumerate(0, [])
    result.comparison.forEach((entry, i) => {
      expect(entry.clusters).toBe(i + 1)
      close(entry.totalWithinSS, minima[i + 1])
    })
    result.withinSS.forEach((value, i) =>
      close(value, cost(ids.filter((j) => result.membership[j] === i + 1))),
    )
    expect(kMeans(data, { clusters: 3, standardized, seed: 0 })).toEqual({
      ...result,
      comparison: [],
    })
  }
  expect(data).toEqual(original)
})

it('computes Ward heights from within-cluster SS increments and silhouettes from row distances', () => {
  const result = hierarchicalClustering(data, { clusters: 3, standardized: false })
  expect(result.membership).toEqual([1, 2, 1, 2, 3, 2])
  expect(result.order).toEqual([4, 0, 2, 1, 3, 5])
  const cumulative = [0, 1, 3.5, 55 / 6, 166, 2287 / 3]
  result.merges.forEach(({ height }, i) =>
    close(height, Math.sqrt(2 * (cumulative[i + 1] - cumulative[i]))),
  )
  const groups = [[0, 2], [1, 3, 5], [4]]
  const average = (i: number, others: number[]) =>
    others.reduce(
      (sum, j) => sum + Math.hypot(data[0][i] - data[0][j], data[1][i] - data[1][j]),
      0,
    ) / others.length
  let total = 0
  groups.forEach((group, c) => {
    let groupTotal = 0
    if (group.length > 1)
      for (const i of group) {
        const own = average(
          i,
          group.filter((j) => j !== i),
        )
        const other = Math.min(...groups.filter((g) => g !== group).map((g) => average(i, g)))
        groupTotal += 1 - own / other
      }
    total += groupTotal
    close(result.silhouetteByCluster[c], groupTotal / group.length)
  })
  close(result.silhouette, total / 6)
  const next = hierarchicalClustering(data, { clusters: 2, standardized: false })
  expect(next.membership).toEqual([1, 1, 1, 1, 2, 1])
  expect(next.merges).toEqual(result.merges)
})

it('uses each linkage definition with both distance metrics', () => {
  const pairs = [
    [0, 0, 4, 6],
    [0, 1, 3, 4],
  ]
  for (const metric of ['euclidean', 'manhattan'] as const) {
    const across =
      metric === 'euclidean' ? [5, Math.sqrt(52), Math.sqrt(20), Math.sqrt(45)] : [7, 10, 6, 9]
    for (const linkage of ['single', 'average', 'complete'] as const) {
      const result = hierarchicalClustering(pairs, {
        clusters: 2,
        metric,
        linkage,
        standardized: false,
      })
      expect(result.membership).toEqual([1, 1, 2, 2])
      const height =
        linkage === 'single'
          ? Math.min(...across)
          : linkage === 'complete'
            ? Math.max(...across)
            : across.reduce((a, b) => a + b) / 4
      close(result.merges[2].height, height)
    }
  }
})

it('limits automatic comparison to distinct rows and resolves tied tree heights deterministically', () => {
  const repeated = [
    [0, 0, 1, 1, 1],
    [2, 2, 4, 4, 4],
  ]
  const result = kMeans(repeated, { clusters: 2, compareTo: 'auto' })
  expect(result.comparison).toHaveLength(2)
  expect(result.totalWithinSS).toBe(0)
  expect(result.silhouette).toBe(1)
  expect(() => kMeans(repeated, { clusters: 2, compareTo: 3 })).toThrow(RangeError)
  const tree = hierarchicalClustering(repeated, { clusters: 3 })
  expect(tree).toEqual(hierarchicalClustering(repeated, { clusters: 3 }))
  expect(tree.counts).toHaveLength(3)
  expect(tree.merges.slice(0, 3).map((m) => m.height)).toEqual([0, 0, 0])
  expect(tree.silhouetteByCluster.every(Number.isFinite)).toBe(true)
})

it('preserves standardized partitions across large shifts and extreme units', () => {
  for (const analyze of [kMeans, hierarchicalClustering]) {
    const reference = analyze(data, { clusters: 3 })
    for (const x of [
      data.map((col) => col.map((v) => v + 2 ** 50)),
      data.map((col, j) => col.map((v) => v * (j ? 1e-200 : 1e200))),
    ]) {
      const result = analyze(x, { clusters: 3 })
      expect(result.membership).toEqual(reference.membership)
      close(result.silhouette, reference.silhouette)
    }
  }
})

it('retains nearby rows when one extreme observation dominates the overall mean', () => {
  const column = [-1e20, 0, 1, 5, 6]
  for (const standardized of [true, false]) {
    for (const analyze of [kMeans, hierarchicalClustering]) {
      const result = analyze([column, column], { clusters: 3, standardized })
      expect(result.membership).toEqual([1, 2, 2, 3, 3])
      close(result.silhouette, (2 * (2 - 1 / 4.5 - 1 / 5.5)) / 5)
    }
  }
})

it('rejects invalid data, counts, settings and oversized trees', () => {
  for (const analyze of [kMeans, hierarchicalClustering]) {
    for (const clusters of [1, 2.5, 6, NaN])
      expect(() => analyze(data, { clusters })).toThrow(RangeError)
    for (const input of [
      [],
      [data[0]],
      [
        [0, 1],
        [1, 2],
      ],
      [data[0], data[1].slice(1)],
      [data[0], data[1].map(() => 3)],
    ])
      expect(() => analyze(input, { clusters: 2 })).toThrow(RangeError)
    expect(() => analyze([data[0], data[1].with(0, NaN)], { clusters: 2 })).toThrow(TypeError)
  }
  for (const invalid of [
    { seed: -1 },
    { seed: 2 ** 31 },
    { starts: 0 },
    { starts: 101 },
    { compareTo: 2 },
    { compareTo: 6 },
  ])
    expect(() => kMeans(data, { clusters: 3, ...invalid })).toThrow(RangeError)
  expect(() => hierarchicalClustering(data, { clusters: 2, metric: 'manhattan' })).toThrow(
    RangeError,
  )
  // @ts-expect-error Validate unsupported linkage methods from JavaScript callers.
  expect(() => hierarchicalClustering(data, { clusters: 2, linkage: 'centroid' })).toThrow(
    RangeError,
  )
  const large = Array.from({ length: 5001 }, (_, i) => i)
  expect(() => hierarchicalClustering([large, large], { clusters: 2 })).toThrow(/5000|5,000/)
})
