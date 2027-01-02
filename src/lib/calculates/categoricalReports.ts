import {
  type BinomialTestResult,
  binomialTest,
  countTotal,
  frequencies,
  chiSquare,
  goodnessOfFit,
} from 'psychpen/categorical'
import { signTest } from 'psychpen/ranks'
import type { Alternative } from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { formatStatistic, inlineP, markBounded, proportionLabel } from '../utils'
import { interval, sampleSize, stat } from './analysisResult'
import {
  completeRows,
  encodeGroups,
  numericColumns,
  sortGroupLabels,
  uniqueVariables,
} from './groups'
import { reportLabel } from './reportLabel'

export { spearmanAnalysis, kendallAnalysis } from './runCorrelation'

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
  table: ReturnType<typeof pub.createTables>['table'],
  title: string,
  result: BinomialTestResult,
  nullValue: number,
  alternative: Alternative,
  alpha: number,
) {
  const direction = { 'two.sided': '≠', less: '＜', greater: '＞' }[alternative]
  return table(
    title,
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
        pub.bounded(result.proportion),
        'π ' + direction + ' ' + proportionLabel(nullValue),
        pub.probability(result.p, undefined, alpha),
        pub.boundedCI(...result.ci),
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
  const { table, tables } = pub.createTables()
  const title = tx('精确二项检验', 'Exact binomial test')
  const report = [
    '## ' + title,
    tx(
      '“{0}”中，{1} 次观测有 {2} 次为“{3}”，占 {4}%。',
      'For “{0}”, {2} of {1} observations were “{3}” ({4}%).',
      reportLabel(variable),
      n,
      successes,
      reportLabel(event),
      percentText(result.proportion * 100),
    ),
    exactTable(table, title, result, proportion, alternative, alpha),
    description.trimEnd(),
  ].join('\n\n')
  return { report, tables }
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
  const { table, tables } = pub.createTables()
  const title = tx('符号检验', 'Sign test')
  const report = [
    '## ' + title,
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
          exactTable(table, title, test, 0.5, alternative, alpha),
          tx(
            '剔除相等值后，检验正差值比例是否为 .5。',
            'The test compares the proportion of positive differences among nonzero differences with .5.',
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
  return { report, tables }
}

function expectedCount(value: number) {
  return formatStatistic(value, 2, false, [5])
}

function sparseNote(expected: number[]) {
  const below5 = expected.filter((n) => n < 5).length
  if (!below5) return ''
  return tx(
    '> 有 {0} 个单元格的期望频数小于 5，最小期望频数为 {1}。χ² 近似可能不可靠。',
    '> Expected counts below 5: {0}. Minimum: {1}. The χ² approximation may be unreliable.',
    below5,
    expectedCount(Math.min(...expected)),
  )
}

function percentText(value: number) {
  return formatStatistic(value, 2, false, [100])
}

function percent(fraction: number) {
  const value = fraction * 100
  return pub.compound([value], ['(%)'], percentText(value) + '%')
}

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
  const { table, tables } = pub.createTables()
  const parts = [
    `## ${reportLabel(variable)} · ${goodness ? tx('χ² 拟合优度检验', 'Chi-square goodness of fit') : tx('频数分布', 'Frequency distribution')}`,
    description,
  ]
  if (!goodness) {
    parts.push(
      table(
        tx('频数分布', 'Frequency distribution'),
        [tx('类别', 'Category'), tx('频数', 'Frequency'), tx('百分比', 'Percent')],
        labels.map((v, i) => [v, observed[i], percent(observed[i] / n)]),
      ),
    )
    return { report: parts.join('\n\n'), tables }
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
      tx('观测与期望频数', 'Observed and expected counts'),
      [
        tx('类别', 'Category'),
        tx('频数', 'Frequency'),
        tx('百分比', 'Percent'),
        tx('期望比例', 'Expected proportion'),
        tx('期望频数', 'Expected count'),
        tx('Pearson 残差', 'Pearson residual'),
      ],
      labels.map((v, i) => [
        v,
        observed[i],
        percent(observed[i] / n),
        percent(target[i] / n),
        pub.formatted(target[i], expectedCount(target[i])),
        pub.value(residuals[i]),
      ]),
    ),
    tx(
      'χ²({0}) = {1}，{2}，Cohen’s <i>w</i> = {3}。',
      'χ²({0}) = {1}, {2}, Cohen’s <i>w</i> = {3}.',
      df,
      stat(chi),
      inlineP(p),
      stat(w),
    ),
    sparseNote(target),
  )
  return { report: parts.filter(Boolean).join('\n\n'), tables }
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
  const { table, tables } = pub.createTables()
  const headers = [
    tx('观测频数', 'Count'),
    tx('行百分比 (%)', 'Row (%)'),
    tx('列百分比 (%)', 'Column (%)'),
    tx('期望频数', 'Expected count'),
  ]
  const parts = [
    tx('## 交叉表与 χ² 独立性检验', '## Crosstab and chi-square test of independence'),
    tx(
      '{0}每格依次列出观测频数、行百分比、列百分比和期望频数。',
      '{0}Each cell shows the count, row percentage, column percentage and expected count.',
      description,
    ),
    table(
      tx('交叉表', 'Crosstab'),
      [row + ' × ' + column, ...b.labels, tx('合计', 'Total')],
      [
        ...observed.map((line, i) => [
          a.labels[i],
          ...line.map((v, j) => {
            const rowPercent = (v / byRow[i]) * 100
            const columnPercent = (v / byColumn[j]) * 100
            return pub.compound(
              [v, rowPercent, columnPercent, expected[i][j]],
              headers,
              tx(
                '{0}<br>{1}% / {2}%<br>期望 {3}',
                '{0}<br>{1}% / {2}%<br>Expected {3}',
                v,
                percentText(rowPercent),
                percentText(columnPercent),
                expectedCount(expected[i][j]),
              ),
            )
          }),
          byRow[i],
        ]),
        [tx('合计', 'Total'), ...byColumn, n],
      ],
    ),
    tx(
      'Pearson χ²({0}) = {1}，{2}（未做连续性校正）。Cramér’s <i>V</i> = {3}。',
      'Pearson χ²({0}) = {1}, {2} (no continuity correction). Cramér’s <i>V</i> = {3}.',
      df,
      stat(chi),
      inlineP(p),
      markBounded(cramersV),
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
        '按表中顺序编码，φ = {0}。双侧 Fisher 精确检验，{1}。',
        'Using the displayed category order, φ = {0}. Two-sided Fisher’s exact test, {1}.',
        markBounded(phi),
        inlineP(fisherP),
      ),
    )
  }
  return { report: parts.filter(Boolean).join('\n\n'), tables }
}
