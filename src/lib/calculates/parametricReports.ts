import { mean } from 'psychpen/descriptive'
import {
  independentZTest,
  oneSampleZTest,
  varianceRatioTest,
  varianceTest,
  type Alternative,
} from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx } from '../locale'
import * as pub from '../publication/table'
import { sampleSize } from './analysisResult'
import { numericColumns, splitGroups, uniqueVariables } from './groups'
import { reportLabel } from './reportLabel'

type Options = { alternative?: Alternative; alpha?: number; expect?: number }
type Grouped = Options & { value: string; group: string }

export function independentSamples(rows: DataRow[], value: string, group: string) {
  uniqueVariables([value, group])
  const { groups, data } = splitGroups(rows, value, group)
  if (groups.length !== 2)
    throw new Error(tx('分组变量需有两个有效水平', 'The grouping variable needs two valid levels'))
  return { groups, data }
}

function testTable(
  title: string,
  sample: string,
  { alternative = 'two.sided', alpha = 0.05 }: Options,
  parameter: string,
  nullValue: number,
  measure: string,
  estimate: number,
  result: { ci: [number, number]; p: number },
  columns: [string, pub.Cell][],
): pub.ResultTable {
  const direction = { 'two.sided': '≠', less: '＜', greater: '＞' }[alternative]
  const confidence = Number(((1 - alpha) * 100).toPrecision(12))
  return {
    id: 'test',
    title,
    sample,
    confidence,
    headers: [
      measure,
      tx('备择假设', 'Alternative'),
      ...columns.map(([key]) => key),
      'p',
      tx('{0}% 置信区间', '{0}% CI', confidence),
    ],
    rows: [
      [
        pub.value(estimate),
        [parameter, direction, nullValue].join(' '),
        ...columns.map(([, v]) => v),
        pub.probability(result.p, undefined, alpha),
        pub.openBounds(...result.ci),
      ],
    ],
  }
}

function groupedReport(
  test: pub.ResultTable,
  subject: string,
  headers: string[],
  rows: pub.Cell[][],
) {
  const groups: pub.ResultTable = {
    id: 'groups',
    title: tx('描述统计', 'Descriptive statistics'),
    sample: test.sample,
    headers,
    rows,
  }
  const tables = [test, groups]
  const report = ['## ' + test.title, subject, ...tables.map(pub.tableMarkdown), test.sample].join(
    '\n\n',
  )
  return { report, tables }
}

function groupSubject(value: string, group: string) {
  return tx(
    '“{0}”按“{1}”分组。',
    '“{0}” grouped by “{1}”. ',
    reportLabel(value),
    reportLabel(group),
  )
}

export function oneSampleZReport(
  rows: DataRow[],
  options: Options & { variable: string; sigma: number },
) {
  const { variable, sigma, expect = 0, alternative, alpha } = options
  const [values] = numericColumns(rows, [variable])
  const result = oneSampleZTest(values, sigma, { mu: expect, alternative, alpha })
  const test = testTable(
    tx('单样本 Z 检验', 'One-sample Z test'),
    sampleSize(values.length, rows.length).trimEnd(),
    options,
    'μ',
    expect,
    tx('样本均值', 'Sample mean'),
    result.estimate,
    result,
    [
      ['SE', pub.value(result.se)],
      ['z', pub.value(result.z)],
    ],
  )
  const report = [
    '## ' + test.title,
    tx(
      '“{0}”的已知总体标准差为 {1}。',
      'The known population SD of “{0}” is {1}.',
      reportLabel(variable),
      sigma,
    ),
    pub.tableMarkdown(test),
    test.sample,
  ].join('\n\n')
  return { report, tables: [test] }
}

export function independentZReport(
  rows: DataRow[],
  options: Grouped & { sigma1: number; sigma2: number },
) {
  const { value, group, sigma1, sigma2, expect = 0, alternative, alpha } = options
  const {
    groups,
    data: [x, y],
  } = independentSamples(rows, value, group)
  const [a, b] = groups.map(reportLabel)
  const result = independentZTest(x, y, sigma1, sigma2, { mu: expect, alternative, alpha })
  const test = testTable(
    tx('独立样本 Z 检验', 'Independent-samples Z test'),
    sampleSize(x.length + y.length, rows.length).trimEnd(),
    options,
    'μ₁ − μ₂',
    expect,
    tx('均值差', 'Mean difference'),
    result.estimate,
    result,
    [
      ['SE', pub.value(result.se)],
      ['z', pub.value(result.z)],
    ],
  )
  return groupedReport(
    test,
    groupSubject(value, group) +
      tx('均值差按“{0}”减“{1}”计算。', 'Mean difference = “{0}” − “{1}”.', a, b),
    [
      tx('组别', 'Group'),
      'n',
      tx('样本均值', 'Sample mean'),
      tx('已知总体标准差', 'Known population SD'),
    ],
    [
      [groups[0], x.length, pub.value(mean(x)), sigma1],
      [groups[1], y.length, pub.value(mean(y)), sigma2],
    ],
  )
}

export function varianceReport(
  rows: DataRow[],
  options: Options & { variable: string; expect: number },
) {
  const { variable, expect, alternative, alpha } = options
  const [values] = numericColumns(rows, [variable])
  const result = varianceTest(values, expect, { alternative, alpha })
  const test = testTable(
    tx('单总体方差 χ² 检验', 'One-sample variance χ² test'),
    sampleSize(values.length, rows.length).trimEnd(),
    options,
    'σ²',
    expect,
    tx('样本方差', 'Sample variance'),
    result.variance,
    result,
    [
      ['χ²', pub.value(result.chiSquare)],
      ['df', result.df],
    ],
  )
  const report = [
    '## ' + test.title,
    tx('变量“{0}”。', 'Variable “{0}”. ', reportLabel(variable)) + test.sample,
    pub.tableMarkdown(test),
  ].join('\n\n')
  return { report, tables: [test] }
}

export function varianceRatioReport(rows: DataRow[], options: Grouped) {
  const { value, group, expect = 1, alternative, alpha } = options
  const {
    groups,
    data: [x, y],
  } = independentSamples(rows, value, group)
  const [a, b] = groups.map(reportLabel)
  const result = varianceRatioTest(x, y, { ratio: expect, alternative, alpha })
  const test = testTable(
    tx('方差比 F 检验', 'Variance ratio F test'),
    sampleSize(x.length + y.length, rows.length).trimEnd(),
    options,
    'σ₁² / σ₂²',
    expect,
    tx('方差比', 'Variance ratio'),
    result.ratio,
    result,
    [
      ['F', pub.value(result.f)],
      ['df₁', result.df1],
      ['df₂', result.df2],
    ],
  )
  return groupedReport(
    test,
    groupSubject(value, group) +
      tx(
        '方差比按“{0}”的方差除以“{1}”的方差计算。',
        'Variance ratio = variance of “{0}” / variance of “{1}”.',
        a,
        b,
      ),
    [tx('组别', 'Group'), 'n', tx('样本方差', 'Sample variance')],
    [
      [groups[0], x.length, pub.value(result.variance1)],
      [groups[1], y.length, pub.value(result.variance2)],
    ],
  )
}
