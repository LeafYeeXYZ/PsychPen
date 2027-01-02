import { hierarchicalClustering, kMeans } from 'psychpen/clustering'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import { bounded, estimate, tableMarkdown, type ResultTable } from '../publication/table'
import { dateSeed, markBounded } from '../utils'
import { coefficient, type ReportChart } from './analysisResult'
import { complete, derivedColumn, sampleNote, type MultivariateSample } from './multivariateData'

export interface ClusteringOptions {
  variables: string[]
  method: 'kmeans' | 'hierarchical'
  clusters: number
  scale: 'z' | 'raw'
  seed?: number
  starts?: number
  compareTo?: number
  metric?: 'euclidean' | 'manhattan'
  linkage?: 'ward' | 'average' | 'single' | 'complete'
}

function scatterplot(
  variables: string[],
  data: number[][],
  cases: number[],
  membership: number[],
  clusters: number,
): ReportChart {
  const series = Array.from({ length: clusters }, (_, i) => ({
    name: tx('第 {0} 类', 'Cluster {0}', i + 1),
    scatter: true,
    data: new Array<[number, number]>(),
    cases: new Array<number>(),
  }))
  membership.forEach((group, i) => {
    const points = series[group - 1]
    points.data.push([data[0][i], data[1][i]])
    points.cases.push(cases[i])
  })
  return {
    title: tx('聚类散点图', 'Cluster scatterplot'),
    x: variables[0],
    y: variables[1],
    series,
  }
}

export function buildClustering(rows: DataRow[] | MultivariateSample, options: ClusteringOptions) {
  const {
    variables,
    method,
    clusters,
    scale,
    seed = dateSeed(),
    starts = 10,
    compareTo,
    metric = 'euclidean',
    linkage = 'ward',
  } = options
  const { data, indices } = complete(rows, variables)
  const cases = indices.map((i) => i + 1)
  const n = indices.length
  const standardized = scale === 'z'
  const result =
    method === 'kmeans'
      ? kMeans(data, { clusters, standardized, starts, seed, compareTo: compareTo ?? 'auto' })
      : hierarchicalClustering(data, { clusters, standardized, metric, linkage })
  const { counts, membership, centers, silhouette, silhouetteByCluster } = result
  const sample = sampleNote(n, rows.length)
  const silhouetteLabel = tx('平均轮廓系数', 'Mean silhouette')
  const companion = scatterplot(variables, data, cases, membership, clusters)
  const tables: ResultTable[] = [
    {
      id: 'clusterSummary',
      title: tx('各类概况', 'Cluster summary'),
      n,
      sample,
      headers: [
        tx('类别', 'Cluster'),
        'n',
        silhouetteLabel,
        ...('withinSS' in result ? [tx('组内平方和', 'Within-cluster SS')] : []),
      ],
      rows: counts.map((count, i) => [
        i + 1,
        count,
        bounded(silhouetteByCluster[i]),
        ...('withinSS' in result ? [estimate(result.withinSS[i])] : []),
      ]),
    },
    {
      id: 'clusterCenters',
      title: tx('各类中心（原始量尺）', 'Cluster centers (original units)'),
      n,
      sample,
      headers: [tx('变量', 'Variable'), ...companion.series.map((group) => group.name)],
      rows: variables.map((variable, j) => [
        variable,
        ...centers.map((center) => estimate(center[j])),
      ]),
    },
  ]
  const parts = [
    method === 'kmeans'
      ? tx('## K-means 聚类', '## K-means clustering')
      : tx('## 层次聚类', '## Hierarchical clustering'),
    tx(
      '按{0}将个案分为 {1} 类，平均轮廓系数为 {2}。',
      'Clustering on {0} yielded {1} clusters with a mean silhouette of {2}.',
      standardized ? tx('标准化值', 'standardized values') : tx('原始值', 'raw values'),
      clusters,
      markBounded(silhouette),
    ),
    tx('N = {0}。{1}', 'N = {0}. {1}', n, sample),
  ]
  if (counts.includes(1))
    parts.push(
      tx('仅含一个个案的类，其轮廓系数记为零。', 'Singleton clusters have a silhouette of zero.'),
    )
  let chart: ReportChart
  if ('comparison' in result) {
    const ss = tx('组内平方和合计', 'Total within-cluster SS')
    const k = tx('类别数', 'Clusters')
    parts.push(
      tx(
        '组内平方和合计为 {0}。随机起点数为 {1}，种子为 {2}。',
        'Total within-cluster SS was {0} ({1} random starts, seed {2}).',
        coefficient(result.totalWithinSS),
        starts,
        seed,
      ),
    )
    tables.push({
      id: 'clusterComparison',
      title: tx('类别数比较', 'Cluster count comparison'),
      n,
      sample,
      headers: [k, ss, silhouetteLabel],
      rows: result.comparison.map((item) => [
        item.clusters,
        estimate(item.totalWithinSS),
        item.silhouette == null ? '—' : bounded(item.silhouette),
      ]),
      notes: [tx('只有一类时，轮廓系数无定义。', 'The silhouette requires at least two clusters.')],
    })
    chart = {
      title: tx('肘部图', 'Elbow plot'),
      x: k,
      y: ss,
      categories: result.comparison.map((item) => String(item.clusters)),
      series: [{ name: ss, data: result.comparison.map((item) => item.totalWithinSS) }],
      companion,
    }
  } else {
    const labels = {
      ward: tx('Ward 法', 'Ward linkage'),
      average: tx('平均联结', 'Average linkage'),
      single: tx('最短联结', 'Single linkage'),
      complete: tx('最长联结', 'Complete linkage'),
    }
    parts.push(
      tx(
        '{0}，采用{1}。',
        '{0} with {1}.',
        labels[linkage],
        metric === 'euclidean'
          ? tx('欧氏距离', 'Euclidean distance')
          : tx('曼哈顿距离', 'Manhattan distance'),
      ),
    )
    chart = {
      title: tx('树状图', 'Dendrogram'),
      x: tx('筛选后行号', 'Filtered row'),
      y: tx('合并高度', 'Merge height'),
      series: [],
      dendrogram: { merges: result.merges, order: result.order, cases, clusters },
      companion,
    }
  }
  for (const table of tables)
    parts.push('### ' + table.title, tableMarkdown(table), ...(table.notes ?? []))
  return {
    report: parts.join('\n\n'),
    tables,
    chart,
    derived: [derivedColumn('Cluster', membership, indices, rows.length)],
  }
}
