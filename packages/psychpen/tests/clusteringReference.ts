import { hierarchicalClustering, kMeans, type HierarchicalOptions } from '../src/clustering.ts'
import { comparisons, reference } from './numericReference.ts'

const { check, report } = comparisons()
for (const line of reference('clusteringReference').trim().split(/\r?\n/)) {
  const item: {
    data: number[][]
    method: 'kmeans' | 'ward.D2' | HierarchicalOptions['linkage']
    metric: HierarchicalOptions['metric']
    standardized: boolean
    membership: number[]
    counts: number[]
    stats: {
      withinSS: number[]
      total: number
      merges: number[][]
      heights: number[]
      order: number[]
    }
    centers: number[][]
    silhouette: number
    byCluster: number[]
  } = JSON.parse(line)
  const { data, method, metric, standardized, membership, counts, stats } = item
  const clusters = counts.length
  const context = [method, metric, standardized, membership.length, data.length, clusters].join(' ')
  const result =
    method === 'kmeans'
      ? kMeans(data, { clusters, standardized, seed: membership.length, starts: data.length })
      : hierarchicalClustering(data, {
          clusters,
          standardized,
          metric,
          linkage: method === 'ward.D2' ? 'ward' : method,
        })
  check('membership', result.membership, membership, 0, context)
  check('counts', result.counts, counts, 0, context)
  check('centers', result.centers.flat(), item.centers.flat(), 1e-12, context)
  check(
    'silhouette',
    [result.silhouette, ...result.silhouetteByCluster],
    [item.silhouette, ...item.byCluster],
    1e-12,
    context,
  )
  if ('merges' in result) {
    check(
      'merges',
      result.merges.flatMap((m) => [m.left, m.right]),
      stats.merges.flat(),
      0,
      context,
    )
    check('order', result.order, stats.order, 0, context)
    check(
      'heights',
      result.merges.map((m) => m.height),
      stats.heights,
      1e-12,
      context,
    )
  } else {
    check(
      'withinSS',
      [...result.withinSS, result.totalWithinSS],
      [...stats.withinSS, stats.total],
      1e-12,
      context,
    )
  }
}
report()
