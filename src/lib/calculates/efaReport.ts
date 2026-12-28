import type { DataRow } from '../../types'
import { tx } from '../locale'
import { possibleFactors } from '../statistics/factors/options'
import { extractionKeys, extractionLabels, rotationKeys, rotationLabels } from './analysisOptions'
import { probability, sampleSize, stat, table, type ReportChart } from './analysisResult'
import { numericColumns, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'
import { runExploratory } from './runFactors'
export { possibleFactors }

type EfaOptions = {
  variables: string[]
  ordinal: boolean
  factors?: number
  compare?: number[]
  extraction: (typeof extractionKeys)[number]
  rotation: (typeof rotationKeys)[number]
  iterations: number
  seed: number
}

export async function efaReport(
  rows: DataRow[],
  { variables, ordinal, factors, compare = [], extraction, rotation, iterations, seed }: EfaOptions,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const p = variables.length
  uniqueVariables(variables)
  if (p < 3)
    throw new Error(
      tx(
        '探索性因素分析至少需要三个题目',
        'Exploratory factor analysis requires at least three items.',
      ),
    )
  const allowed = possibleFactors(p)
  const requested = factors ?? 0
  if (
    (requested !== 0 && !allowed.includes(requested)) ||
    compare.some((k) => !allowed.includes(k))
  )
    throw new Error(
      tx(
        '{0} 个题目最多允许 {1} 个因子，请检查模型自由度',
        'With {0} items, select at most {1} factors to retain sufficient degrees of freedom.',
        p,
        allowed.at(-1),
      ),
    )
  if (!Number.isInteger(iterations) || iterations < 10 || iterations > 1000)
    throw new Error(
      tx('平行分析次数应在 10 至 1000 之间', 'Choose 10 to 1,000 parallel analysis replications.'),
    )
  if (!Number.isInteger(seed) || seed < 0 || seed > 2147483647)
    throw new Error(
      tx('随机种子须为 0 至 2147483647 的整数', 'Enter an integer seed from 0 to 2147483647'),
    )
  const columns = numericColumns(rows, variables)
  const n = columns[0].length
  if (n <= p)
    throw new Error(
      tx('完整样本量须大于题目数', 'The number of complete cases must exceed the item count.'),
    )
  columns.forEach((column, i) => {
    const levels = new Set(column).size
    if (levels < 2)
      throw new Error(tx('题目 {0} 没有变异', 'Item {0} has no variation.', variables[i]))
    if (ordinal && levels > 8)
      throw new Error(
        tx(
          '有序题 {0} 超过 8 个水平，请检查题目或选择连续模式',
          'Ordinal item {0} has more than 8 levels. Check the coding or use continuous data.',
          variables[i],
        ),
      )
  })
  const { kmo, chi, df, pValue, suggested, k, spectrum, items, structure, phi, fit, variance } =
    await runExploratory(
      {
        columns: columns.map((col) => Float64Array.from(col)),
        ordinal,
        requested,
        compare,
        extraction,
        rotation,
        iterations,
        seed,
      },
      signal,
    )
  const names = variables.map(reportLabel)
  const labels = Array.from({ length: k }, (_, i) => 'F' + (i + 1))
  const oblique = k > 1 && rotation !== 'varimax' && rotation !== 'none'
  const parts = [
    tx('## 探索性因素分析（EFA）', '## Exploratory factor analysis (EFA)'),
    tx(
      '{0}共 {1} 题，使用{2}矩阵，{3}，{4}。',
      '{0}Items: {1}. Correlations: {2}. {3}, {4}.',
      sampleSize(n, rows.length),
      p,
      ordinal ? tx('多分相关', 'Polychoric') : tx('Pearson 相关', 'Pearson correlation'),
      extractionLabels()[extraction],
      rotationLabels()[k === 1 ? 'none' : rotation],
    ),
    tx(
      'KMO = {0}。Bartlett 球形检验 χ²({1}) = {2}，p = {3}。',
      'KMO = {0}. Bartlett’s test of sphericity: χ²({1}) = {2}, p = {3}.',
      stat(kmo),
      df,
      stat(chi),
      probability(pValue),
    ),
    ...(ordinal
      ? [
          tx(
            '> 有序题按数值排序。拟合指标与球形检验基于多分相关，未作 WLSMV 校正。',
            '> Ordinal levels follow numeric order. Fit indices and Bartlett’s test use polychoric correlations without WLSMV correction.',
          ),
        ]
      : []),
    tx('### 因子数与拟合比较', '### Factor retention and fit'),
    tx(
      '平行分析建议 {0} 个因子，特征值大于 1 的成分有 {1} 个。{2}提取 {3} 个因子。',
      'Parallel analysis suggests {0} factors. Components with eigenvalues above 1: {1}. Factors extracted: {3} ({2}).',
      suggested,
      spectrum.filter(([v]) => v > 1).length,
      requested
        ? tx('按指定值', 'specified count')
        : tx('按平行分析和模型自由度', 'parallel analysis and available degrees of freedom'),
      k,
    ),
    ...(!requested && suggested !== k
      ? [
          tx(
            '> 建议因子数超出可拟合范围，请减少因子数。',
            '> The suggested count exceeds the model limit. Reduce the number of factors.',
          ),
        ]
      : []),
    table(
      [tx('因子数', 'Factors'), 'χ²', 'df', 'p', 'RMSEA', 'CFI', 'TLI', 'RMSR'],
      fit.map(([count, x, d, pv, ...indices]) => [
        count,
        stat(x),
        Number.isFinite(d) ? d : '—',
        probability(pv),
        ...indices.map(stat),
      ]),
    ),
    tx('### 模式矩阵与共同度', '### Pattern matrix and communalities'),
    tx(
      'MSA 为逐题取样适切性，h² 为共同度，u² 为独特性。粗体标出绝对值 ≥ .40 的载荷。',
      'MSA measures sampling adequacy for each item. h² is communality and u² is uniqueness. Bold loadings have absolute values ≥ .40.',
    ),
    table(
      [tx('题目', 'Item'), 'MSA', 'h²', 'u²', ...labels],
      items.map(([msa, h, u, ...loadings], i) => [
        names[i],
        stat(msa),
        stat(h),
        stat(u),
        ...loadings.map((v) => (Math.abs(v) >= 0.4 ? `<b>${stat(v)}</b>` : stat(v))),
      ]),
    ),
  ]
  if (items.some(([, h]) => h >= 1 || h < 0))
    parts.push(
      tx(
        '> 有共同度超出合理范围，请检查 Heywood 情形，尝试减少因子数或更换提取方法。',
        '> Communalities outside [0, 1] suggest a Heywood case. Try fewer factors or another extraction method.',
      ),
    )
  if (oblique)
    parts.push(
      tx('### 结构矩阵', '### Structure matrix'),
      table(
        [tx('题目', 'Item'), ...labels],
        structure.map((v, i) => [names[i], ...v.map(stat)]),
      ),
    )
  if (k > 1)
    parts.push(
      tx('### 因子相关', '### Factor correlations'),
      table(
        [tx('因子', 'Factor'), ...labels],
        phi.map((v, i) => [labels[i], ...v.map(stat)]),
      ),
    )
  parts.push(
    tx('### 解释方差', '### Variance explained'),
    table(
      [
        tx('因子', 'Factor'),
        tx('方差贡献', 'Variance'),
        tx('比例', 'Proportion'),
        tx('累计比例', 'Cumulative proportion'),
      ],
      variance.map((v, i) => [labels[i], ...v.map(stat)]),
    ),
    ...(oblique
      ? [
          tx(
            '斜交旋转允许因子相关，贡献为模式载荷与结构载荷的乘积之和。',
            'Oblique rotation allows correlated factors. Each contribution sums the products of pattern and structure loadings.',
          ),
        ]
      : []),
    tx('### 碎石图与平行分析', '### Scree plot and parallel analysis'),
    tx(
      '随机种子 {0}。按相同样本量与题目数模拟 {1} 次独立正态数据。将最小残差法的公因子特征值与模拟第 95 百分位比较，保留从第一项起连续超过阈值的因子。',
      'Seed: {0}. The analysis simulates {1} independent normal datasets of the same size. It retains consecutive minimum-residual common factors whose eigenvalues exceed the simulated 95th percentile, starting with the first.',
      seed,
      iterations,
    ),
    table(
      [
        tx('序号', 'Index'),
        tx('原相关矩阵', 'Observed matrix'),
        tx('公因子', 'Common factor'),
        tx('模拟 P95', 'Simulated P95'),
      ],
      spectrum.map((v, i) => [i + 1, ...v.map(stat)]),
    ),
  )
  const chart: ReportChart = {
    title: tx('碎石图', 'Scree plot'),
    x: tx('序号', 'Index'),
    y: tx('特征值', 'Eigenvalue'),
    categories: spectrum.map((_, i) => String(i + 1)),
    series: [
      tx('原相关矩阵', 'Observed matrix'),
      tx('公因子', 'Common factor'),
      tx('模拟 P95', 'Simulated P95'),
    ].map((name, i) => ({
      name,
      data: spectrum.map((v) => v[i]),
    })),
  }
  return { report: parts.join('\n\n'), chart }
}
