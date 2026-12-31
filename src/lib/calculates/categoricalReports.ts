import {
  type BinomialTestResult,
  binomialTest,
  countTotal,
  frequencies,
  chiSquare,
  goodnessOfFit,
} from 'psychpen/categorical'
import { kendallRanks, kendallSample } from 'psychpen/correlation'
import { ranks, signTest, spearmanRanks } from 'psychpen/ranks'
import type { Alternative } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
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

export function spearmanAnalysis(rows: DataRow[], options: RankOptions) {
  return rankCorrelation(rows, options, 'spearman')
}

export function kendallAnalysis(rows: DataRow[], options: RankOptions) {
  return rankCorrelation(rows, options, 'kendall')
}

function rankCorrelation(
  rows: DataRow[],
  { variables, correction = 'none' }: RankOptions,
  method: 'spearman' | 'kendall',
) {
  if (variables.length < 2)
    throw new Error(tx('请至少选择两个变量', 'Select at least two variables.'))
  uniqueVariables(variables)
  checkPairCount(variables.length)
  const columns = numericColumns(rows, variables)
  const n = columns[0].length
  const kendall = method === 'kendall'
  const symbol = kendall ? 'τ-b' : 'ρ'
  const name = kendall ? 'Kendall τ-b' : 'Spearman'
  const approximation = kendall
    ? tx('正态近似', 'Normal approximation')
    : tx('t 近似', 't approximation')
  const samples = kendall
    ? ({ kind: method, columns: columns.map(kendallSample) } as const)
    : ({ kind: method, columns: columns.map(ranks) } as const)
  const matrix: pub.Cell[][] = variables.map((_, i) =>
    variables.map((_name, j) => (i === j ? '1' : '')),
  )
  const pairs: pub.Cell[][] = []
  const ps: number[] = []
  for (let i = 0; i < columns.length; i++) {
    for (let j = i + 1; j < columns.length; j++) {
      const test =
        samples.kind === 'kendall'
          ? kendallRanks(samples.columns[i], samples.columns[j])
          : spearmanRanks(samples.columns[i], samples.columns[j])
      const { p, exact } = test
      const coefficient = pub.value('tau' in test ? test.tau : test.rho)
      matrix[i][j] = matrix[j][i] = coefficient
      ps.push(p)
      pairs.push([
        variables[i],
        variables[j],
        coefficient,
        pub.probability(p),
        exact ? tx('精确置换', 'Exact permutation') : approximation,
      ])
    }
  }
  const headers = [
    tx('变量 A', 'Variable A'),
    tx('变量 B', 'Variable B'),
    symbol,
    tx('双侧 p', 'Two-tailed p'),
    tx('检验方法', 'Test'),
  ]
  if (correction !== 'none') {
    headers.push(correlationCorrections()[correction] + ' p')
    adjust(ps, correction).forEach((p, i) => pairs[i].push(pub.probability(p)))
  }
  const notes = []
  if (samples.columns.some((col) => col.tied))
    notes.push(
      kendall
        ? tx(
            '有并列值的变量对采用并列校正的正态近似。',
            'Pairs with ties use a tie-adjusted normal approximation.',
          )
        : tx('并列值取平均秩。', 'Ties use average ranks.'),
    )
  if (correction === 'none' && pairs.length > 1)
    notes.push(tx('p 值未校正。', 'Unadjusted p values.'))
  const sample = {
    n,
    sample: tx('所有所选变量均有效的记录。', 'Complete cases across all selected variables.'),
    correction: correlationCorrections()[correction],
    notes,
  }
  const tables: pub.ResultTable[] = [
    {
      ...sample,
      id: 'matrix',
      title: tx('{0} 等级相关矩阵', '{0} rank correlation matrix', name),
      headers: [symbol, ...variables],
      rows: matrix.map((row, i) => [variables[i], ...row]),
    },
    {
      ...sample,
      id: 'pairs',
      title: tx('{0} 等级相关检验', '{0} rank correlation tests', name),
      headers,
      rows: pairs,
    },
  ]
  const report = [
    tx('## {0} 等级相关', '## {0} rank correlation', name),
    (sampleSize(n, rows.length) + notes.join(tx('', ' '))).trimEnd(),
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
  const n = countTotal(weights)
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

type ExactOptions = { alternative?: Alternative; alpha?: number }

function exactTable(
  result: BinomialTestResult,
  nullValue: number,
  alternative: Alternative,
  alpha: number,
) {
  const direction = { 'two.sided': '≠', less: '＜', greater: '＞' }[alternative]
  return table(
    [
      'n',
      tx('观测比例', 'Observed proportion'),
      tx('备择假设', 'Alternative'),
      tx('精确 p', 'Exact p'),
      'Clopper–Pearson ' + Number((100 * (1 - alpha)).toPrecision(12)) + '% CI',
    ],
    [
      [
        result.n,
        stat(result.proportion),
        'π ' + direction + ' ' + nullValue,
        probability(result.p),
        interval(...result.ci),
      ],
    ],
  )
}

export function binomialReport(
  rows: DataRow[],
  {
    variable,
    event,
    count,
    proportion = 0.5,
    alternative = 'two.sided',
    alpha = 0.05,
  }: ExactOptions & { variable: string; event: string; count?: string; proportion?: number },
) {
  const { valid, weights, n, description } = observations(rows, [variable], count)
  const counts = frequencies(
    valid.map((row) => String(row[variable])),
    weights,
  )
  if (!event || counts.size > 2 || (counts.size === 2 && !counts.has(event)))
    throw new Error(
      tx(
        '请选择二分类变量，并核对目标事件的原始值。',
        'Choose a binary variable and check the raw target value.',
      ),
    )
  const successes = counts.get(event) ?? 0
  const result = binomialTest(successes, n, proportion, alternative, alpha)
  return [
    tx('## 精确二项检验', '## Exact binomial test'),
    tx(
      '“{0}”中，{1} 次观测有 {2} 次为“{3}”，占 {4}%。',
      'For “{0}”, {2} of {1} observations were “{3}” ({4}%).',
      reportLabel(variable),
      n,
      successes,
      reportLabel(event),
      (result.proportion * 100).toFixed(2),
    ),
    exactTable(result, proportion, alternative, alpha),
    description.trimEnd(),
  ].join('\n\n')
}

export function signReport(
  rows: DataRow[],
  {
    variables,
    expect = 0,
    alternative = 'two.sided',
    alpha = 0.05,
  }: ExactOptions & { variables: string[]; expect?: number },
) {
  if (variables.length < 1 || variables.length > 2)
    throw new Error(tx('请选择一列或两列配对数据。', 'Select one column or two paired columns.'))
  uniqueVariables(variables)
  const [x, y] = numericColumns(rows, variables)
  const { positive, negative, ties, test } = signTest(x, y ?? expect, alternative, alpha)
  return [
    tx('## 符号检验', '## Sign test'),
    tx(
      '“{0}”高于{1}的有 {2} 条，低于的有 {3} 条，相等的有 {4} 条。',
      '“{0}” was higher than {1} in {2} cases, lower in {3} and equal in {4}.',
      reportLabel(variables[0]),
      y ? '“' + reportLabel(variables[1]) + '”' : expect,
      positive,
      negative,
      ties,
    ),
    ...(test
      ? [
          exactTable(test, 0.5, alternative, alpha),
          tx(
            '剔除相等值后，检验正差值比例是否为 0.5。',
            'The test compares the proportion of positive differences among nonzero differences with 0.5.',
          ),
        ]
      : [
          tx(
            '所有差值均为零，无法进行符号检验。',
            'All differences are zero. No signs remain to test.',
          ),
        ]),
    sampleSize(x.length, rows.length).trimEnd(),
  ].join('\n\n')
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
  const counts = frequencies(
    valid.map((row) => String(row[variable])),
    weights,
  )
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
  const {
    expected: target,
    residuals,
    chiSquare: chi,
    df,
    p,
    w,
  } = goodnessOfFit(
    observed,
    custom ? labels.map((key) => Number(proportions.get(key))) : undefined,
  )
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
      probability(p),
      stat(w),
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
  const {
    byRow,
    byColumn,
    expected,
    chiSquare: chi,
    df,
    p,
    cramersV,
    association,
  } = chiSquare(observed)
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
      probability(p),
      stat(cramersV),
    ),
    sparseNote(expected.flat()),
  ]
  if (association) {
    const { oddsRatio, phi, fisherP } = association
    if (oddsRatio) {
      parts.push(
        tx(
          '第一行相对第二行，第一列相对第二列的优势比 OR = {0}，Wald 95% CI {1}。',
          'First vs. second row and first vs. second column: OR = {0}, Wald 95% CI {1}.',
          stat(oddsRatio.estimate),
          interval(...oddsRatio.ci),
        ),
      )
    } else
      parts.push(
        tx(
          '存在零频数格，不报告常规对数优势比及 Wald 区间。',
          'A zero cell count precludes the usual log odds ratio and Wald interval.',
        ),
      )
    parts.push(
      tx(
        '按表中顺序编码，φ = {0}。双侧 Fisher 精确检验 p = {1}。',
        'Using the displayed category order, φ = {0}. Two-sided Fisher’s exact p = {1}.',
        stat(phi),
        probability(fisherP),
      ),
    )
  }
  return parts.filter(Boolean).join('\n\n')
}
