import { possibleFactors, type exploratory } from 'psychpen/factors'

import type { DataRow } from '../../types'
import { numericValue } from '../checkers'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { formatPair, formatStatistic, inlineP, markBounded } from '../utils'
import { extractionLabels, rotationLabels } from './analysisOptions'
import { sampleSize, stat, type ReportChart } from './analysisResult'
import { efaSettings, type EfaOptions } from './efaSettings'
import { uniqueVariables } from './groups'
import { justIdentified } from './latentReport'
import { reportLabel } from './reportLabel'
import { runExploratory } from './runFactors'
export { possibleFactors }

type Result = ReturnType<typeof exploratory>
type Table = ReturnType<typeof pub.createTables>['table']

function loading(value: number, cutoff: number, highlight = false) {
  const text = formatStatistic(value, 3, false, [-0.4, 0.4, -cutoff, cutoff])
  return pub.formatted(value, highlight && Math.abs(value) >= 0.4 ? '<b>' + text + '</b>' : text)
}

function eigenvalues(observed: number, threshold: number) {
  const values = formatPair(observed, threshold)
  return [observed, threshold].map((x, i) => pub.formatted(x, values[i]))
}

function scoreFile(indices: number[], labels: string[], values: number[][]) {
  const chunks: BlobPart[] = ['\ufeff', ['row', ...labels].join(','), '\r\n']
  for (let i = 0; i < indices.length; i += 4096) {
    const lines = values.slice(i, i + 4096).map((row, j) => [indices[i + j] + 1, ...row].join(','))
    chunks.push(new Blob([lines.join('\r\n'), '\r\n']))
  }
  return new Blob(chunks, { type: 'text/csv;charset=utf-8' })
}

export async function efaReport(rows: DataRow[], options: EfaOptions, signal: AbortSignal) {
  signal.throwIfAborted()
  const { variables, ordinal, extraction, rotation, iterations, seed, crossLoading = 0.3 } = options
  const settings = efaSettings(options)
  const { requested, compare, ordinalItems } = settings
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
  // The CSV uses these same filtered row positions, even when incomplete cases occur between complete ones.
  const indices: number[] = []
  rows.forEach((row, i) => {
    if (variables.every((key) => typeof row[key] === 'number')) indices.push(i)
  })
  const n = indices.length
  if (n <= p)
    throw new Error(
      tx('完整样本量须大于题目数', 'The number of complete cases must exceed the item count.'),
    )
  const columns = variables.map((key) =>
    Float64Array.from(indices, (i) => numericValue(rows[i][key])),
  )
  columns.forEach((column, i) => {
    const levels = new Set(column).size
    if (levels < 2)
      throw new Error(tx('题目 {0} 没有变异', 'Item {0} has no variation.', variables[i]))
    if ((ordinal === true || ordinalItems?.includes(i)) && levels > 8)
      throw new Error(
        tx(
          '有序题 {0} 超过 8 个水平，请检查题目或选择连续模式',
          'Ordinal item {0} has more than 8 levels. Check the coding or use continuous data.',
          variables[i],
        ),
      )
  })
  const result = await runExploratory({ columns, ...settings }, signal)
  const {
    kmo,
    chi,
    df,
    pValue,
    suggested,
    k,
    spectrum,
    items,
    structure,
    phi,
    fit,
    variance,
    scores,
    parallel,
  } = result
  const { table, tables } = pub.createTables()
  const labels = Array.from({ length: k }, (_, i) => 'F' + (i + 1))
  const oblique = k > 1 && rotation !== 'varimax' && rotation !== 'none'
  const parts = [
    tx('## 探索性因素分析（EFA）', '## Exploratory factor analysis (EFA)'),
    tx(
      '{0}共 {1} 题，使用{2}矩阵，{3}，{4}。',
      '{0}Items: {1}. Correlations: {2}. {3}, {4}.',
      sampleSize(n, rows.length),
      p,
      ordinalItems
        ? tx('混合相关', 'Mixed correlation')
        : ordinal
          ? tx('多分相关', 'Polychoric')
          : tx('Pearson 相关', 'Pearson correlation'),
      extractionLabels()[extraction],
      rotationLabels()[k === 1 ? 'none' : rotation],
    ),
    tx(
      'KMO = {0}。Bartlett 球形检验 χ²({1}) = {2}，{3}。',
      'KMO = {0}. Bartlett’s test of sphericity gives χ²({1}) = {2}, {3}.',
      markBounded(kmo, undefined, 3),
      df,
      stat(chi),
      inlineP(pValue),
    ),
    ...(ordinal
      ? [
          tx(
            '> 有序题按数值排序。拟合指标与球形检验基于估计的相关矩阵，未作 WLSMV 校正。',
            '> Ordinal levels follow numeric order. Fit indices and Bartlett’s test use the estimated correlations without WLSMV correction.',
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
            '> 建议因子数超出可拟合范围，已采用最接近的可拟合因子数。',
            '> The suggested count falls outside the estimable range. The nearest feasible count was used.',
          ),
        ]
      : []),
    table(
      tx('因子数与拟合比较', 'Factor retention and fit'),
      [tx('因子数', 'Factors'), 'χ²', 'df', 'p', 'RMSEA', 'CFI', 'TLI', 'RMSR'],
      fit.map(([count, x, d, pv, ...metrics]) => [
        count,
        pub.value(x),
        Number.isFinite(d) ? d : '—',
        pub.probability(pv),
        ...metrics.map((v) => pub.estimate(v)),
      ]),
    ),
    fit.some(([, , d]) => d === 0) ? justIdentified() : '',
    fit.some(([, x]) => !Number.isFinite(x))
      ? tx(
          '> 因子提取失败或模型隐含矩阵非正定时，无法计算 χ² 及相关拟合指标。',
          '> The χ² test and related fit indices are unavailable if extraction fails or the model-implied matrix is not positive definite.',
        )
      : '',
    fit.some(([, x, , , cfi]) => Number.isFinite(x) && !Number.isFinite(cfi))
      ? tx(
          '基线模型的 χ² 不超过其自由度时，CFI 无定义。',
          'CFI is unavailable when the baseline χ² does not exceed its degrees of freedom.',
        )
      : '',
    tx(
      'RMSR 采用 psych::fa 的相关矩阵输入口径。按不重复题对计算的残差均方根等于表中 RMSR × √2。',
      'RMSR follows psych::fa with a correlation matrix as input. Multiply it by √2 for the root mean square residual over distinct item pairs.',
    ),
    ...retentionReport(result, !!ordinal, table),
    tx('### 模式矩阵与共同度', '### Pattern matrix and communalities'),
    tx(
      'MSA 为逐题取样适切性，h² 为共同度，u² 为独特性。粗体标出绝对值 ≥ 0.40 的载荷。',
      'MSA measures sampling adequacy for each item. h² is communality and u² is uniqueness. Bold loadings have absolute values ≥ 0.40.',
    ),
    table(
      tx('模式矩阵与共同度', 'Pattern matrix and communalities'),
      [tx('题目', 'Item'), 'MSA', 'h²', 'u²', ...labels],
      items.map(([msa, h, u, ...loadings], i) => [
        variables[i],
        pub.bounded(msa, undefined, 3),
        pub.bounded(h, undefined, 3),
        pub.bounded(u, undefined, 3),
        ...loadings.map((v) => loading(v, crossLoading, true)),
      ]),
    ),
  ]
  if (items.some(([, h]) => h >= 1 || h < 0))
    parts.push(
      tx(
        '> 有共同度小于 0 或达到 1，请检查 Heywood 情形，尝试减少因子数或更换提取方法。',
        '> Communalities below 0 or at least 1 suggest a Heywood case. Try fewer factors or another extraction method.',
      ),
    )
  if (settings.target)
    parts.push(
      tx('### 旋转目标', '### Rotation targets'),
      tx(
        '数字表示希望载荷接近的值，「—」表示该载荷不设目标。',
        'Numbers are target values for the loadings. A dash indicates a free loading.',
      ),
      table(
        tx('旋转目标', 'Rotation targets'),
        [tx('题目', 'Item'), ...labels],
        settings.target.map((row, i) => [variables[i], ...row.map((v) => (v === null ? '—' : v))]),
      ),
    )
  parts.push(...diagnosticReport(result, variables, labels, crossLoading, table))
  if (scores) {
    parts.push(
      tx('### 因子得分权重', '### Factor score weights'),
      options.scores === 'bartlett'
        ? tx('采用 Bartlett 法。', 'Scores use Bartlett’s method.')
        : tx('采用回归法。', 'Scores use the regression method.'),
      ordinal === true
        ? ''
        : tx(
            '连续题按样本均值和标准差标准化。',
            'Continuous items use sample means and standard deviations for standardization.',
          ),
      ordinal
        ? tx(
            '有序题用各类别对应的潜在正态反应条件均值近似计分。',
            'Ordinal scores use approximate latent responses given by the normal conditional mean within each category.',
          )
        : '',
      table(
        tx('因子得分权重', 'Factor score weights'),
        [tx('题目', 'Item'), ...labels],
        scores.weights.map((row, i) => [variables[i], ...row.map((v) => pub.estimate(v))]),
      ),
      tx(
        '得分 CSV 的行号从筛选后的第 1 行算起，跳过缺失记录。逐人得分需在当前结果中单独下载。',
        'CSV row numbers start at 1 after filtering and skip incomplete cases. Download individual scores separately from the current results.',
      ),
    )
  }
  if (oblique)
    parts.push(
      tx('### 结构矩阵', '### Structure matrix'),
      table(
        tx('结构矩阵', 'Structure matrix'),
        [tx('题目', 'Item'), ...labels],
        structure.map((v, i) => [variables[i], ...v.map((x) => pub.bounded(x, undefined, 3))]),
      ),
    )
  if (k > 1)
    parts.push(
      tx('### 因子相关', '### Factor correlations'),
      table(
        tx('因子相关', 'Factor correlations'),
        [tx('因子', 'Factor'), ...labels],
        phi.map((v, i) => [labels[i], ...v.map((x) => pub.bounded(x, undefined, 3))]),
      ),
    )
  if (ordinalItems) {
    parts.push(
      tx('### 混合相关矩阵', '### Mixed correlation matrix'),
      tx(
        '有序题为 {0}。连续题之间用 Pearson 相关，有序题之间用多分相关，连续题与有序题之间用多列相关。',
        'Ordinal items are {0}. Pairs of continuous items use Pearson correlations, pairs of ordinal items use polychoric correlations, and mixed pairs use polyserial correlations.',
        ordinalItems.map((i) => reportLabel(variables[i])).join(', '),
      ),
      table(
        tx('混合相关矩阵', 'Mixed correlation matrix'),
        [tx('题目', 'Item'), ...variables],
        result.correlationMatrix.map((row, i) => [
          variables[i],
          ...row.map((v) => pub.bounded(v, undefined, 3)),
        ]),
      ),
    )
  }
  parts.push(
    tx('### 解释方差', '### Variance explained'),
    table(
      tx('解释方差', 'Variance explained'),
      [
        tx('因子', 'Factor'),
        tx('方差贡献', 'Variance'),
        tx('比例', 'Proportion'),
        tx('累计比例', 'Cumulative proportion'),
      ],
      variance.map(([contribution, share, cumulative], i) => [
        labels[i],
        pub.value(contribution),
        pub.bounded(share, undefined, 3),
        pub.bounded(cumulative, undefined, 3),
      ]),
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
    parallel.method === 'permutation'
      ? tx(
          '随机种子 {0}。逐题独立置换作答，保留类别频数并重新估计相关矩阵。有效 {1} / {2} 次，相关估计失败 {3} 次，因子提取失败 {4} 次。',
          'Seed {0}. Independent permutations preserve item frequencies and re-estimate correlations. Valid draws {1} / {2}, with {3} correlation failures and {4} extraction failures.',
          seed,
          parallel.valid,
          parallel.attempts,
          parallel.failures.correlation,
          parallel.failures.extraction,
        )
      : tx(
          '随机种子 {0}。按相同样本量与题目数模拟 {1} 次独立正态数据。',
          'Seed {0}. The analysis simulates {1} independent normal datasets of the same size.',
          seed,
          iterations,
        ),
    tx(
      '将最小残差法的公因子特征值与模拟第 95 百分位比较，保留从第一项起连续超过阈值的因子。',
      'Retain consecutive minimum-residual common factors whose eigenvalues exceed the simulated 95th percentile, starting with the first.',
    ),
    table(
      tx('碎石图与平行分析', 'Scree plot and parallel analysis'),
      [
        tx('序号', 'Index'),
        tx('原相关矩阵', 'Observed matrix'),
        tx('公因子', 'Common factor'),
        tx('模拟 P95', 'Simulated P95'),
      ],
      spectrum.map(([raw, common, threshold], i) => [
        i + 1,
        pub.estimate(raw),
        ...eigenvalues(common, threshold),
      ]),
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
  const attachment = scores && scoreFile(indices, labels, scores.values)
  return { report: parts.filter(Boolean).join('\n\n'), tables, chart, attachment }
}

function retentionReport({ retention, spectrum }: Result, ordinal: boolean, table: Table) {
  const { map, ekc, vss } = retention ?? {}
  const parts: string[] = []
  if (map)
    parts.push(
      tx('### Velicer 最小平均偏相关（MAP）', '### Velicer’s minimum average partial (MAP)'),
      tx(
        'MAP 建议保留 {0} 个成分。剔除这些主成分后，其余题间偏相关的平方均值最小。',
        'MAP suggests {0} components. Removing them minimizes the mean squared partial correlation between items.',
        map.suggested,
      ),
      table(
        'MAP',
        [tx('剔除成分数', 'Components removed'), 'MAP'],
        map.values.map((value, i) => [i, pub.estimate(value)]),
      ),
    )
  if (ekc)
    parts.push(
      tx('### 经验 Kaiser 准则（EKC）', '### Empirical Kaiser criterion (EKC)'),
      tx(
        'EKC 建议保留 {0} 个成分，从首个特征值起连续超过对应阈值。',
        'EKC suggests {0} components whose eigenvalues consecutively exceed their thresholds starting with the first.',
        ekc.suggested,
      ),
      ordinal
        ? tx('含有序题时，EKC 阈值为近似值。', 'EKC thresholds are approximate for ordinal items.')
        : '',
      table(
        'EKC',
        [tx('序号', 'Index'), tx('特征值', 'Eigenvalue'), tx('EKC 阈值', 'EKC threshold')],
        ekc.reference.map((v, i) => [i + 1, ...eigenvalues(spectrum[i][0], v)]),
      ),
    )
  if (vss)
    parts.push(
      tx('### 极简结构（VSS）', '### Very simple structure (VSS)'),
      tx(
        '复杂度 1 和 2 的最佳因子数分别为 {0} 和 {1}。各候选模型采用 Varimax 旋转，每题按绝对值保留一或两个最大载荷，VSS 越大越好。',
        'The best counts are {0} at complexity 1 and {1} at complexity 2. Each candidate uses Varimax and retains one or two largest absolute loadings per item. Higher VSS indicates better fit.',
        vss.suggested[0] ?? '—',
        vss.suggested[1] ?? '—',
      ),
      vss.failed.length
        ? tx(
            '以下因子数未得到适当解，已排除：{0}。',
            'No admissible solution was available for these counts: {0}.',
            vss.failed.join(', '),
          )
        : '',
      table(
        'VSS',
        [tx('因子数', 'Factors'), 'VSS 1', 'VSS 2'],
        vss.values.map((row, i) => [i + 1, ...row.map((v) => pub.bounded(v, undefined, 3))]),
      ),
    )
  return parts
}

function diagnosticReport(
  { diagnostics, bootstrap, congruence }: Result,
  names: string[],
  labels: string[],
  cutoff: number,
  table: Table,
) {
  const item = tx('题目', 'Item')
  const parts: string[] = []
  if (labels.length > 1)
    parts.push(
      tx('### 题目复杂度与交叉载荷', '### Item complexity and cross-loadings'),
      tx(
        '{0} 道题的次载荷绝对值达到 {1}，标为交叉载荷。主次差为两者绝对值之差，复杂度越接近 1，载荷越集中于一个因子。',
        '{0} items have a secondary loading of at least {1} in absolute value and are flagged for cross-loading. The gap compares absolute magnitudes. Complexity near 1 indicates a loading concentrated on one factor.',
        diagnostics.filter((d) => d.crossLoading).length,
        cutoff,
      ),
      table(
        tx('题目复杂度与交叉载荷', 'Item complexity and cross-loadings'),
        [
          item,
          tx('复杂度', 'Complexity'),
          tx('主因子', 'Primary'),
          tx('主载荷', 'Primary loading'),
          tx('次因子', 'Secondary'),
          tx('次载荷', 'Secondary loading'),
          tx('主次差', 'Gap'),
          tx('交叉载荷', 'Cross-loading'),
        ],
        diagnostics.map((d, i) => [
          names[i],
          pub.value(d.complexity),
          labels[d.primary - 1],
          loading(d.primaryLoading, cutoff),
          d.secondary === null ? '—' : labels[d.secondary - 1],
          d.secondaryLoading === null ? '—' : loading(d.secondaryLoading, cutoff),
          d.gap === null ? '—' : pub.estimate(d.gap),
          d.crossLoading ? tx('是', 'Yes') : tx('否', 'No'),
        ]),
      ),
    )
  if (congruence)
    parts.push(
      tx('### Tucker 因子一致性', '### Tucker factor congruence'),
      tx(
        '按载荷相似度一一配对。方向为 −1 时先反转本次因子，再报告一致性。系数越接近 1，载荷模式越相似。',
        'Factors are paired by loading similarity. A direction of −1 reverses the fitted factor before comparison. Coefficients closer to 1 indicate more similar patterns.',
      ),
      table(
        tx('Tucker 因子一致性', 'Tucker factor congruence'),
        [tx('参考因子', 'Reference'), tx('本次因子', 'Fitted'), tx('方向', 'Direction'), 'Tucker'],
        congruence.order.map((j, i) => [
          labels[i],
          labels[j],
          congruence.signs[i],
          pub.bounded(congruence.coefficients[i], undefined, 3),
        ]),
      ),
      tx(
        '配对前的一致性系数保留原始方向，行对应参考因子，列对应本次因子。',
        'Before matching, signed coefficients compare reference factors in rows with fitted factors in columns.',
      ),
      table(
        tx('配对前的一致性', 'Congruence before matching'),
        [tx('参考因子', 'Reference'), ...labels],
        congruence.matrix.map((row, i) => [
          labels[i],
          ...row.map((v) => pub.bounded(v, undefined, 3)),
        ]),
      ),
    )
  if (bootstrap) {
    const {
      admissible,
      valid,
      attempts,
      failures,
      confidence,
      lower,
      upper,
      primary,
      congruence: similarities,
    } = bootstrap
    parts.push(
      tx(
        '### Bootstrap 载荷区间与结构稳定性',
        '### Bootstrap loading intervals and structural stability',
      ),
      tx(
        '固定因子数，按人重抽样并对齐因子。有效 {0} / {1} 次。Tucker 均值衡量因子与原样本的一致性，主因子一致率为各题最大绝对载荷仍落在原因子上的比例。',
        'Resampling participants with the factor count fixed yielded {0} / {1} valid aligned solutions. Mean Tucker congruence compares each factor with the original. Primary agreement is the proportion of draws with the largest absolute loading on the same factor.',
        valid,
        attempts,
      ),
    )
    if (valid < attempts)
      parts.push(
        tx(
          '> 排除的重抽样中，相关估计失败 {0} 次，提取失败 {1} 次，不适当解 {2} 次，旋转失败 {3} 次，对齐失败 {4} 次。结果仅基于有效样本。',
          '> Exclusions included {0} correlation failures, {1} extraction failures, {2} improper solutions, {3} rotation failures and {4} alignment failures. Results use valid draws only.',
          failures.correlation,
          failures.extraction,
          failures.improper,
          failures.rotation,
          failures.alignment,
        ),
      )
    if (valid > 0)
      parts.push(
        table(
          tx('Tucker 均值', 'Mean Tucker'),
          [tx('因子', 'Factor'), tx('Tucker 均值', 'Mean Tucker')],
          similarities.map((v, i) => [labels[i], pub.bounded(v, undefined, 3)]),
        ),
      )
    const intervals = Number.isFinite(lower[0][0])
    if (!intervals)
      parts.push(
        admissible
          ? tx(
              '有效重抽样不足 90%，不报告载荷区间。',
              'Fewer than 90% of draws were valid, so loading intervals are omitted.',
            )
          : tx(
              '原样本的因子解不适当，不报告载荷区间。',
              'The original solution is inadmissible, so loading intervals are omitted.',
            ),
      )
    else
      parts.push(
        tx(
          '以下为载荷的逐项 {0}% 百分位置信区间。',
          'The table gives pointwise {0}% percentile confidence intervals for loadings.',
          Number((100 * confidence).toPrecision(12)),
        ),
      )
    if (valid > 0)
      parts.push(
        table(
          intervals
            ? tx('主因子一致率与载荷区间', 'Primary agreement and loading intervals')
            : tx('主因子一致率', 'Primary agreement'),
          [item, tx('主因子一致率', 'Primary agreement'), ...(intervals ? labels : [])],
          lower.map((row, i) => [
            names[i],
            pub.bounded(primary[i], undefined, 3),
            ...(intervals ? row.map((v, j) => pub.bounds(v, upper[i][j])) : []),
          ]),
        ),
      )
  }
  return parts
}
