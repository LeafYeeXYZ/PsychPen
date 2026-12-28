import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sum } from '../statistics/base'
import { c2p } from '../statistics/distribution/c'
import { fisherExact, ranks, spearman } from '../statistics/nonparam/rank'
import { adjust, correlationCorrections, type Correction } from './adjust'
import { interval, probability, sampleSize, stat, table } from './analysisResult'
import {
  checkPairCount,
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
  uniqueVariables,
} from './groups'
import { reportLabel } from './reportLabel'

type RankOptions = { variables: string[]; correction?: Correction }

export function spearmanAnalysis(rows: DataRow[], { variables, correction = 'none' }: RankOptions) {
  if (variables.length < 2)
    throw new Error(tx('请至少选择两个变量', 'Select at least two variables.'))
  uniqueVariables(variables)
  checkPairCount(variables.length)
  const columns = numericColumns(rows, variables).map(ranks)
  const n = columns[0].values.length
  const matrix: pub.Cell[][] = variables.map((_, i) =>
    variables.map((_name, j) => (i === j ? '1' : '')),
  )
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const { rho, p, exact } = spearman(columns[i], columns[j])
      matrix[i][j] = matrix[j][i] = pub.value(rho)
      ps.push(p)
      pairs.push([
        variables[i],
        variables[j],
        pub.value(rho),
        pub.probability(p),
        exact ? tx('精确置换', 'Exact permutation') : tx('t 近似', 't approximation'),
      ])
    }
  }
  const headers = [
    tx('变量 A', 'Variable A'),
    tx('变量 B', 'Variable B'),
    'ρ',
    tx('双侧 p', 'Two-tailed p'),
    tx('检验方法', 'Test'),
  ]
  if (correction !== 'none') {
    headers.push(correlationCorrections()[correction] + ' p')
    adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  }
  const note = tx(
    '采用平均秩处理并列值。无并列且 n ≤ 9 时枚举秩排列，其余采用双侧 t 近似。',
    'Ties use average ranks. Untied samples with n ≤ 9 use exact permutations. All other tests use a two-tailed t approximation.',
  )
  const sample = {
    n,
    sample: tx('所有所选变量均有效的记录。', 'Complete cases across all selected variables.'),
    correction: correlationCorrections()[correction],
    notes: [note],
  }
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'matrix',
      title: tx('Spearman 等级相关矩阵', 'Spearman rank correlation matrix'),
      headers: ['ρ', ...variables],
      rows: matrix.map((row, i) => [variables[i], ...row]),
    },
    {
      ...sample,
      id: 'pairs',
      title: tx('Spearman 等级相关检验', 'Spearman rank correlation tests'),
      headers,
      rows: pairs,
    },
  ]
  const report = [
    tx('## Spearman 等级相关', '## Spearman rank correlation'),
    sampleSize(n, rows.length) +
      note +
      (correction === 'none' ? tx('p 值未校正。', 'Unadjusted p values.') : ''),
    ...tables.map((t) => pub.tableMarkdown(t)),
  ].join('\n\n')
  return { report, tables }
}

type FrequencyOptions = {
  variable: string
  kind: 'frequency' | 'uniform' | 'custom'
  expected?: { category: string; weight: number }[]
  count?: string
}
type CrossOptions = { row: string; column: string; count?: string }

function observations(rows: DataRow[], groups: string[], count?: string) {
  const valid = completeRows(rows, count ? [count] : [], groups)
  const weights = valid.map((row) => (count ? Number(row[count]) : 1))
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0))
    throw new Error(tx('频数列只能包含非负整数', 'Frequencies must be nonnegative integers.'))
  const n = sum(weights)
  if (!Number.isSafeInteger(n) || !n)
    throw new Error(
      tx('总频数必须是有效的正整数', 'The total frequency must be a positive integer.'),
    )
  const description =
    sampleSize(valid.length, rows.length) +
    (count
      ? tx(
          '按“{0}”加权，总频数 {1}。',
          'Weighted by “{0}”. Total frequency: {1}. ',
          reportLabel(count),
          n,
        )
      : '')
  return { valid, weights, n, description }
}

function sparseNote(expected: number[]) {
  const below5 = expected.filter((n) => n < 5).length
  if (!below5) return ''
  return tx(
    '> 有 {0} 个单元格的期望频数小于 5，最小期望频数为 {1}。',
    '> Expected counts below 5: {0}. Minimum: {1}.',
    below5,
    stat(Math.min(...expected)),
  )
}
const percent = (fraction: number) => (fraction * 100).toFixed(2) + '%'

export function frequencyReport(
  rows: DataRow[],
  { variable, kind, expected = [], count }: FrequencyOptions,
) {
  const { valid, weights, n, description } = observations(rows, [variable], count)
  const counts = new Map<string, number>()
  valid.forEach((row, i) => {
    const key = String(row[variable])
    counts.set(key, (counts.get(key) ?? 0) + weights[i])
  })
  const custom = kind === 'custom'
  const proportions = new Map<string, number>()
  if (custom) {
    for (const item of expected) {
      if (
        !item?.category ||
        !Number.isFinite(item.weight) ||
        item.weight <= 0 ||
        proportions.has(item.category)
      )
        throw new Error(
          tx(
            '请为每个类别指定唯一名称和正的期望权重',
            'Enter a unique label and a positive expected weight for each category.',
          ),
        )
      proportions.set(item.category, item.weight)
      if (!counts.has(item.category)) counts.set(item.category, 0)
    }
    if (counts.size !== proportions.size)
      throw new Error(
        tx('请为所有观测类别填写期望权重', 'Enter expected weights for all observed categories.'),
      )
  }
  if (counts.size > 10000)
    throw new Error(
      tx(
        '类别数超过 10000，请检查分类变量',
        'Over 10,000 categories. Check the categorical variable.',
      ),
    )
  const labels = sortGroupLabels(
    counts.keys(),
    valid.every((r) => typeof r[variable] === 'number') &&
      [...counts.keys()].every((key) => Number.isFinite(Number(key))),
  )
  const observed = labels.map((key) => counts.get(key) ?? 0)
  const goodness = kind !== 'frequency'
  const parts = [
    `## ${reportLabel(variable)} · ${goodness ? tx('χ² 拟合优度检验', 'Chi-square goodness of fit') : tx('频数分布', 'Frequency distribution')}`,
    description,
  ]
  if (!goodness) {
    parts.push(
      table(
        [tx('类别', 'Category'), tx('频数', 'Frequency'), tx('百分比', 'Percent')],
        labels.map((v, i) => [reportLabel(v), observed[i], percent(observed[i] / n)]),
      ),
    )
    return parts.join('\n\n')
  }
  if (labels.length < 2)
    throw new Error(
      tx('拟合优度检验至少需要两个类别', 'Goodness of fit requires at least two categories.'),
    )
  const total = custom ? sum(Array.from(proportions.values())) : labels.length
  const target = labels.map((key) => n * ((proportions.get(key) ?? 1) / total))
  if (target.some((v) => !(v > 0)))
    throw new Error(tx('请检查期望权重的量纲', 'Check the scale of the expected weights.'))
  const residuals = target.map((e, i) => (observed[i] - e) / Math.sqrt(e))
  const chi = sum(residuals.map((r) => r ** 2)),
    df = labels.length - 1
  parts.push(
    custom
      ? tx('根据预设权重换算各类别期望比例。', 'Expected proportions use the specified weights.')
      : tx(
          '原假设为各类别等概率。',
          'The null hypothesis assigns equal probability to each category.',
        ),
    table(
      [
        tx('类别', 'Category'),
        tx('频数', 'Frequency'),
        tx('百分比', 'Percent'),
        tx('期望比例', 'Expected proportion'),
        tx('期望频数', 'Expected count'),
        tx('Pearson 残差', 'Pearson residual'),
      ],
      labels.map((v, i) => [
        reportLabel(v),
        observed[i],
        percent(observed[i] / n),
        percent(target[i] / n),
        stat(target[i]),
        stat(residuals[i]),
      ]),
    ),
    tx(
      'χ²({0}) = {1}，p = {2}，Cohen’s w = {3}。',
      'χ²({0}) = {1}, p = {2}, Cohen’s w = {3}.',
      df,
      stat(chi),
      probability(c2p(chi, df)),
      stat(Math.sqrt(chi / n)),
    ),
    sparseNote(target),
  )
  return parts.filter(Boolean).join('\n\n')
}

export function crossReport(rows: DataRow[], { row, column, count }: CrossOptions) {
  const { valid, weights, n, description } = observations(rows, [row, column], count)
  const a = encodeGroups(valid, row),
    b = encodeGroups(valid, column)
  const r = a.labels.length,
    c = b.labels.length
  if (r * c > 10000)
    throw new Error(
      tx(
        '交叉表超过 10000 个单元格，请检查分类变量',
        'The crosstab exceeds 10,000 cells. Check the categorical variables.',
      ),
    )
  const observed = a.labels.map(() => b.labels.map(() => 0))
  weights.forEach((w, i) => {
    observed[a.codes[i]][b.codes[i]] += w
  })
  const byRow = observed.map(sum),
    byColumn = b.labels.map((_, j) => sum(observed.map((v) => v[j])))
  if ([...byRow, ...byColumn].includes(0))
    throw new Error(
      tx(
        '存在总频数为零的整行或整列，请删除相应的空类别',
        'Remove empty categories with zero row or column totals.',
      ),
    )
  const expected = byRow.map((x) => byColumn.map((y) => (x * y) / n))
  const chi = sum(expected.map((v, i) => sum(v.map((e, j) => (observed[i][j] - e) ** 2 / e))))
  const df = (r - 1) * (c - 1)
  const parts = [
    tx('## 交叉表与 χ² 独立性检验', '## Crosstab and chi-square test of independence'),
    tx(
      '{0}每格依次列出观测频数、行百分比、列百分比和期望频数。',
      '{0}Each cell shows the count, row percentage, column percentage and expected count.',
      description,
    ),
    table(
      [
        reportLabel(row) + ' × ' + reportLabel(column),
        ...b.labels.map(reportLabel),
        tx('合计', 'Total'),
      ],
      [
        ...observed.map((line, i) => [
          reportLabel(a.labels[i]),
          ...line.map((v, j) =>
            tx(
              '{0}<br>{1} / {2}<br>期望 {3}',
              '{0}<br>{1} / {2}<br>Expected {3}',
              v,
              percent(v / byRow[i]),
              percent(v / byColumn[j]),
              stat(expected[i][j]),
            ),
          ),
          byRow[i],
        ]),
        [tx('合计', 'Total'), ...byColumn, n],
      ],
    ),
    tx(
      'Pearson χ²({0}) = {1}，p = {2}（未做连续性校正）。Cramér’s V = {3}。',
      'Pearson χ²({0}) = {1}, p = {2} (no continuity correction). Cramér’s V = {3}.',
      df,
      stat(chi),
      probability(c2p(chi, df)),
      stat(Math.sqrt(chi / (n * Math.min(r - 1, c - 1)))),
    ),
    sparseNote(expected.flat()),
  ]
  if (r === 2 && c === 2) {
    const [[x, y], [z, t]] = observed
    if (Math.min(x, y, z, t) > 0) {
      const log = Math.log((x * t) / (y * z)),
        d = 1.95996398454 * Math.sqrt(1 / x + 1 / y + 1 / z + 1 / t)
      parts.push(
        tx(
          '第一行相对第二行，第一列相对第二列的优势比 OR = {0}，Wald 95% CI {1}。',
          'First vs. second row and first vs. second column: OR = {0}, Wald 95% CI {1}.',
          stat(Math.exp(log)),
          interval(Math.exp(log - d), Math.exp(log + d)),
        ),
      )
    } else
      parts.push(
        tx(
          '存在零频数格，不报告常规对数优势比及 Wald 区间。',
          'A zero cell count precludes the usual log odds ratio and Wald interval.',
        ),
      )
    const phi = (x * t - y * z) / Math.sqrt(byRow[0] * byRow[1] * byColumn[0] * byColumn[1])
    parts.push(
      tx(
        '按表中顺序编码，φ = {0}。双侧 Fisher 精确检验 p = {1}。',
        'Using the displayed category order, φ = {0}. Two-sided Fisher’s exact p = {1}.',
        stat(phi),
        probability(fisherExact(observed)),
      ),
    )
  }
  return parts.filter(Boolean).join('\n\n')
}
