import {
  canonicalCorrelation,
  principalComponents,
  type PrincipalComponentResult,
} from 'psychpen/ordination'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import {
  bounded,
  estimate,
  probability,
  tableMarkdown,
  value,
  type ResultTable,
} from '../publication/table'
import { markBounded } from '../utils'
import { coefficient, type ReportChart } from './analysisResult'
import { complete, derivedColumn, sampleNote, type MultivariateSample } from './multivariateData'

export interface PCAOptions {
  variables: string[]
  matrix: 'correlation' | 'covariance'
  components?: number
}

export interface CCAOptions {
  x: string[]
  y: string[]
}

function scoreColumns(prefix: string, scores: number[][], indices: number[], total: number) {
  return scores[0].map((_, j) =>
    derivedColumn(
      prefix + (j + 1),
      scores.map((row) => row[j]),
      indices,
      total,
    ),
  )
}

function reportText(title: string, summary: string, tables: ResultTable[]) {
  return [
    '## ' + title,
    summary,
    ...tables.flatMap((t) => ['### ' + t.title, tableMarkdown(t), ...(t.notes ?? [])]),
  ].join('\n\n')
}

function componentPlots(
  result: PrincipalComponentResult,
  variables: string[],
  labels: string[],
): ReportChart {
  const { eigenvalues, components, scores, loadings } = result
  const eigenvalue = tx('特征值', 'Eigenvalue')
  const chart: ReportChart = {
    title: tx('碎石图', 'Scree plot'),
    x: tx('主成分', 'Principal component'),
    y: eigenvalue,
    categories: labels,
    series: [{ name: eigenvalue, data: eigenvalues }],
  }
  if (components >= 2) {
    const sx = Math.sqrt(eigenvalues[0])
    const sy = Math.sqrt(eigenvalues[1])
    chart.companion = {
      title: tx('主成分双标图', 'PCA biplot'),
      x: tx('PC1 标准化得分', 'Standardized PC1 score'),
      y: tx('PC2 标准化得分', 'Standardized PC2 score'),
      series: [
        {
          name: tx('个案', 'Cases'),
          scatter: true,
          data: scores.map(([x, y]): [number, number] => [x / sx, y / sy]),
        },
      ],
      vectorLabel: tx('载荷', 'Loadings'),
      vectors: variables.map((name, j) => ({ name, x: loadings[j][0], y: loadings[j][1] })),
    }
  }
  return chart
}

export function buildPCA(
  rows: DataRow[] | MultivariateSample,
  { variables, matrix, components }: PCAOptions,
) {
  const { data, indices } = complete(rows, variables)
  const result = principalComponents(data, { matrix, components })
  const { n, rank, eigenvalues, explained, cumulative, loadings, scores, components: k } = result
  const sample = sampleNote(n, rows.length)
  const loading = matrix === 'correlation' ? bounded : estimate
  const label =
    matrix === 'covariance'
      ? tx('协方差矩阵', 'Covariance matrix')
      : tx('相关矩阵', 'Correlation matrix')
  const summary = [
    tx(
      '第一主成分解释了总方差的 {0}%。',
      'The first component explained {0}% of the total variance.',
      coefficient(100 * explained[0]),
    ),
    k > 1 && k < rank
      ? tx(
          '保留的前 {0} 个主成分累计解释了 {1}%。',
          'The {0} retained components together explained {1}%.',
          k,
          coefficient(100 * cumulative[k - 1]),
        )
      : k === 1
        ? tx('仅保留该成分。', 'Only this component was retained.')
        : tx('保留了全部 {0} 个非零成分。', 'All {0} nonzero components were retained.', k),
    tx('N = {0}。{1}', 'N = {0}. {1}', n, sample),
  ]
  if (rank < variables.length)
    summary.push(
      tx(
        '矩阵的秩为 {0}，已排除零方差成分。',
        'The matrix had rank {0}. Zero-variance components were excluded.',
        rank,
      ),
    )
  const variable = tx('变量', 'Variable')
  const labels = eigenvalues.map((_, i) => 'PC' + (i + 1))
  const tables: ResultTable[] = [
    {
      id: 'variance',
      title: tx('方差贡献', 'Variance explained'),
      n,
      sample,
      headers: [
        tx('主成分', 'Component'),
        tx('特征值', 'Eigenvalue'),
        tx('贡献率 (%)', 'Explained (%)'),
        tx('累计贡献率 (%)', 'Cumulative (%)'),
      ],
      rows: eigenvalues.map((e, i) => [
        labels[i],
        estimate(e),
        estimate(explained[i] * 100),
        estimate(cumulative[i] * 100),
      ]),
    },
    {
      id: 'loadings',
      title: tx('主成分载荷', 'Component loadings'),
      n,
      sample,
      headers: [variable, ...labels.slice(0, k)],
      rows: variables.map((name, i) => [name, ...loadings[i].map((v) => loading(v))]),
      notes: [
        matrix === 'covariance'
          ? tx(
              '载荷是原始变量与标准化主成分得分的协方差。',
              'Loadings are covariances between the original variables and standardized component scores.',
            )
          : tx(
              '载荷是变量与主成分得分的相关系数。',
              'Loadings are correlations between variables and component scores.',
            ),
      ],
    },
    {
      id: 'matrix',
      title: label,
      n,
      sample,
      headers: [variable, ...variables],
      rows: variables.map((name, i) => [name, ...result.matrix[i].map((v) => loading(v))]),
    },
  ]
  return {
    report: reportText(
      tx('主成分分析（PCA）', 'Principal component analysis (PCA)'),
      summary.join(tx('', ' ')),
      tables,
    ),
    tables,
    chart: componentPlots(result, variables, labels),
    derived: scoreColumns('PC', scores, indices, rows.length),
  }
}

export function buildCCA(rows: DataRow[] | MultivariateSample, { x, y }: CCAOptions) {
  const { data, indices } = complete(rows, [...x, ...y])
  const result = canonicalCorrelation(data.slice(0, x.length), data.slice(x.length))
  const { n, correlations, tests } = result
  const sample = sampleNote(n, rows.length)
  const summary =
    tx(
      '第一对典型变量的相关系数为 {0}。',
      'The first canonical correlation was {0}. ',
      markBounded(correlations[0]),
    ) + tx('N = {0}。{1}', 'N = {0}. {1}', n, sample)
  const pair = tx('典型变量对', 'Pair')
  const labels = correlations.map((_, i) => 'U' + (i + 1) + '–V' + (i + 1))
  const sets = [
    { label: 'X', names: x, set: result.x },
    { label: 'Y', names: y, set: result.y },
  ]
  const tables: ResultTable[] = [
    {
      id: 'canonical',
      title: tx('典型相关与序贯检验', 'Canonical correlations and sequential tests'),
      n,
      sample,
      headers: [
        pair,
        tx('典型相关', 'Canonical r'),
        'Wilks’ Λ',
        tx('近似 χ²', 'Approx. χ²'),
        'df',
        'p',
        tx('X 冗余指数', 'X redundancy'),
        tx('Y 冗余指数', 'Y redundancy'),
      ],
      rows: tests.map(({ lambda, chiSquare, df, p }, i) => [
        labels[i],
        bounded(correlations[i]),
        bounded(lambda),
        value(chiSquare),
        df,
        probability(p),
        bounded(result.x.redundancy[i]),
        bounded(result.y.redundancy[i]),
      ]),
      notes: [
        tx(
          '每行用 Bartlett 近似检验该对及其后各对的典型相关是否均为零，p 值未经多重校正。',
          'Each Bartlett approximation tests whether the current and all remaining canonical correlations are zero. The p values are unadjusted.',
        ),
        tx(
          '冗余指数表示另一组的典型变量平均能解释本组变量多大比例的方差。',
          'Redundancy is the mean proportion of variance in each set explained by the opposite set’s canonical variate.',
        ),
      ],
    },
    {
      id: 'coefficients',
      title: tx('典型权重与载荷', 'Canonical weights and loadings'),
      n,
      sample,
      repeat: 3,
      headers: [
        pair,
        tx('变量组', 'Set'),
        tx('变量', 'Variable'),
        tx('标准化权重', 'Standardized weight'),
        tx('结构系数', 'Structure coefficient'),
        tx('交叉载荷', 'Cross-loading'),
      ],
      rows: labels.flatMap((label, i) =>
        sets.flatMap(({ label: group, names, set }) =>
          names.map((name, j) => [
            label,
            group,
            name,
            estimate(set.weights[j][i]),
            bounded(set.structure[j][i]),
            bounded(set.crossLoadings[j][i]),
          ]),
        ),
      ),
      notes: [
        tx(
          'U 为 X 组的典型变量，V 为 Y 组的典型变量。',
          'U and V denote the canonical variates of sets X and Y, respectively.',
        ),
      ],
    },
  ]
  return {
    report: reportText(
      tx('典型相关分析（CCA）', 'Canonical correlation analysis (CCA)'),
      summary,
      tables,
    ),
    tables,
    derived: [
      ...scoreColumns('U', result.x.scores, indices, rows.length),
      ...scoreColumns('V', result.y.scores, indices, rows.length),
    ],
  }
}
