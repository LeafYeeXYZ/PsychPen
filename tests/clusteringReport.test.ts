import { hierarchicalClustering, kMeans } from 'psychpen/clustering'
import { afterEach, expect, it } from 'vite-plus/test'

import { buildClustering, type ClusteringOptions } from '../src/lib/calculates/clusteringReport'
import { getLanguage, setLanguage } from '../src/lib/locale'

const originalLanguage = getLanguage()
afterEach(() => setLanguage(originalLanguage, false))

const rows = [
  { x: 1, y: 2, z: 3 },
  { x: 2, y: 2 },
  { x: 20, y: 20, z: 22 },
  { x: 2, y: 4, z: 4 },
  { x: 22, y: 23, z: 25 },
  { x: 1, y: 2, z: 3 },
]
const options: ClusteringOptions = {
  variables: ['x', 'y', 'z'],
  method: 'kmeans',
  scale: 'z',
  clusters: 2,
  seed: 47,
}
const data = [
  [1, 20, 2, 22, 1],
  [2, 20, 4, 23, 2],
  [3, 22, 4, 25, 3],
]

it.each(['zh', 'en'] as const)(
  'matches saved classes and raw case coordinates in %s',
  (language) => {
    setLanguage(language, false)
    const { chart, tables, report, derived } = buildClustering(rows, options)
    const expected = kMeans(data, { clusters: 2, seed: 47 })
    expect(derived).toEqual([{ name: 'Cluster', values: [1, undefined, 2, 1, 2, 1] }])
    expect(report).toContain(language === 'zh' ? '平均轮廓系数' : 'Mean silhouette')
    expect(report).toContain('47')
    expect(report).not.toMatch(/undefined|NaN|Infinity/)
    expect(chart.categories).toEqual(['1', '2', '3', '4'])
    expect(chart.series[0].data[1]).toBe(expected.totalWithinSS)
    expect(chart.companion).toMatchObject({
      x: 'x',
      y: 'y',
      series: [
        {
          cases: [1, 4, 6],
          data: [
            [1, 2],
            [2, 4],
            [1, 2],
          ],
        },
        {
          cases: [3, 5],
          data: [
            [20, 20],
            [22, 23],
          ],
        },
      ],
    })
    const [summary, centers, comparison] = tables
    expect(summary.rows[0][2]).toMatchObject({ value: expected.silhouetteByCluster[0] })
    expect(summary.rows[1][3]).toMatchObject({ value: expected.withinSS[1] })
    expect(centers.rows[0][1]).toMatchObject({ value: expected.centers[0][0] })
    expect(comparison.rows[0][2]).toBe('—')
    expect(comparison.rows[1][2]).toMatchObject({ value: expected.silhouette })
  },
)

it('keeps dendrogram leaves, row numbers and cluster assignments aligned after cutting the tree', () => {
  setLanguage('en', false)
  for (const clusters of [2, 3]) {
    const spec = { clusters, metric: 'manhattan', linkage: 'average' } as const
    const expected = hierarchicalClustering(data, spec)
    const { chart, report, derived } = buildClustering(rows, {
      ...options,
      method: 'hierarchical',
      ...spec,
    })
    expect(report).toContain('Average linkage with Manhattan distance')
    expect(report).not.toMatch(/seed|starts|K-means/)
    expect(chart.dendrogram).toEqual({
      clusters,
      cases: [1, 3, 4, 5, 6],
      order: expected.order,
      merges: expected.merges,
    })
    expect(chart.companion?.series).toHaveLength(clusters)
    chart.companion?.series.forEach((group, i) => {
      for (const row of group.cases ?? []) expect(derived[0].values[row - 1]).toBe(i + 1)
    })
  }
})

it('limits automatic comparisons to distinct observations and rejects incompatible settings', () => {
  const repeated = [...rows, ...rows]
  expect(buildClustering(repeated, options).chart.categories).toHaveLength(4)
  expect(() => buildClustering(rows, { ...options, variables: ['x', 'x'] })).toThrow()
  expect(() => buildClustering(rows, { ...options, compareTo: 1 })).toThrow()
  expect(() =>
    buildClustering(rows, {
      ...options,
      method: 'hierarchical',
      metric: 'manhattan',
      linkage: 'ward',
    }),
  ).toThrow()
})

it('uses raw distances when requested and keeps imported variable names intact', () => {
  const dataRows = rows.map(({ x, y, z }) => ({ 'x|0': x, y, z }))
  const result = buildClustering(dataRows, {
    ...options,
    scale: 'raw',
    variables: ['x|0', 'y', 'z'],
    compareTo: 2,
  })
  expect(result.chart.companion?.x).toBe('x|0')
  expect(result.report).toContain('x\\|0')
  expect(result.chart.series[0].data).toHaveLength(2)
  const expected = kMeans(data, { clusters: 2, standardized: false, seed: 47 })
  expect(result.chart.series[0].data[1]).toBe(expected.totalWithinSS)
})
