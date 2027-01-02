import {
  type Alternative,
  OneSampleTTest,
  PeerSampleTTest,
  TwoSampleTTest,
  WelchTTest,
} from 'psychpen/tests'

import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import * as pub from '../publication/table'
import { proportionLabel } from '../utils'
import { sampleSize } from './analysisResult'
import { standardizedCI, standardizedNotes } from './effectIntervals'
import { numericColumns, twoGroups } from './groups'
import { reportLabel } from './reportLabel'
import { permutationOptions, runPermutation, type PermutationSettings } from './runPermutation'

export type TOptions = { alternative: Alternative; alpha: number; expect: number }
type TRequest = TOptions &
  (
    | { kind: 'one'; variable: string }
    | { kind: 'paired'; variable1: string; variable2: string }
    | { kind: 'independent' | 'welch'; dataVar: string; groupVar: string }
  )
const directionNames = (tr: Translate = tx) => ({
  'two.sided': tr('双尾', 'Two-tailed'),
  less: tr('左尾', 'Left tail'),
  greater: tr('右尾', 'Right tail'),
})
const hypotheses = { 'two.sided': '≠', less: '＜', greater: '＞' }

function pairedSample(rows: DataRow[], variable1: string, variable2: string) {
  if (variable1 === variable2)
    throw new Error(tx('请选择不同的配对变量', 'Select two different paired variables.'))
  const labels = [variable1, variable2]
  const [x, y] = numericColumns(rows, labels)
  return { labels, x, y }
}

export function tTestAnalysis(
  rows: DataRow[],
  request: TRequest & PermutationSettings,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const options = permutationOptions(request)
  if (!options) return tTestReport(rows, request)
  const { kind, expect, alpha } = request
  if (kind === 'paired') {
    const paired = pairedSample(rows, request.variable1, request.variable2)
    return runPermutation({ kind, ...paired, options, alpha, expect }, signal)
  }
  if (kind !== 'independent')
    throw new Error(tx('此检验不支持置换。', 'Permutation is unavailable for this test.'))
  const { dataVar, groupVar } = request
  const { group1label, group2label, group1data, group2data } = twoGroups(rows, dataVar, groupVar)
  return runPermutation(
    {
      kind,
      x: group1data,
      y: group2data,
      labels: [group1label, group2label],
      dataVar,
      groupVar,
      options,
      alpha,
      expect,
    },
    signal,
  )
}

function sample(rows: DataRow[], request: TRequest) {
  const { expect, alternative, alpha } = request
  switch (request.kind) {
    case 'one': {
      const [values] = numericColumns(rows, [request.variable])
      const test = new OneSampleTTest(values, expect, alternative, alpha)
      return {
        test,
        labels: [request.variable],
        title: tx('单样本 t 检验', 'One-sample t test'),
        subject: tx('变量“{0}”', '“{0}”', reportLabel(request.variable)),
      }
    }
    case 'paired': {
      const { variable1, variable2 } = request
      const { labels, x, y } = pairedSample(rows, variable1, variable2)
      const test = new PeerSampleTTest(x, y, alternative, expect, alpha)
      return {
        test,
        labels,
        title: tx('配对样本 t 检验', 'Paired-samples t test'),
        subject: tx(
          '变量“{0}”与“{1}”',
          '“{0}” and “{1}”',
          reportLabel(variable1),
          reportLabel(variable2),
        ),
      }
    }
    default: {
      const { dataVar, groupVar, kind } = request
      const { group1label, group2label, group1data, group2data } = twoGroups(
        rows,
        dataVar,
        groupVar,
      )
      const Test = kind === 'welch' ? WelchTTest : TwoSampleTTest
      const test = new Test(group1data, group2data, alternative, expect, alpha)
      return {
        test,
        labels: [group1label, group2label],
        title:
          kind === 'welch'
            ? tx('Welch 不等方差 t 检验', 'Welch’s t test')
            : tx('独立样本 t 检验', 'Independent-samples t test'),
        subject: tx(
          '变量“{0}”（按“{1}”分组）',
          '“{0}” grouped by “{1}”',
          reportLabel(dataVar),
          reportLabel(groupVar),
        ),
      }
    }
  }
}

export function tTestReport(rows: DataRow[], request: TRequest) {
  const { alternative, alpha, expect } = request
  const { test, labels: names, title, subject } = sample(rows, request)
  const labels = names.map(reportLabel)
  const simple = 'mean' in test
  const measure = simple ? tx('均值', 'Mean') : tx('均值差', 'Mean difference')
  const estimate = simple ? test.mean : test.meanDiff
  const summary = simple
    ? [[test.mean, test.std, test.df]]
    : [
        [test.meanA, test.stdA, 'dfA' in test ? test.dfA : test.df],
        [test.meanB, test.stdB, 'dfB' in test ? test.dfB : test.df],
      ]
  const order = simple
    ? ''
    : tx('均值差按“{0}”减“{1}”计算。', 'Mean difference = “{0}” − “{1}”. ', labels[0], labels[1])
  const confidence = Number(((1 - alpha) * 100).toPrecision(12))
  const welch = request.kind === 'welch'
  const d = request.kind === 'paired' ? 'dz' : 'd'
  const ci = welch
    ? undefined
    : 'dfA' in test
      ? standardizedCI(test.cohenD, test.dfA + 1, alpha, test.dfB + 1)
      : standardizedCI(test.cohenD, test.df + 1, alpha)
  const n = 'dfA' in test ? test.dfA + test.dfB + 2 : test.df + 1
  const notes = standardizedNotes(request.kind, expect)
  if (n < rows.length) notes.unshift(sampleSize(n, rows.length).trimEnd())
  if (!welch && !ci)
    notes.push(tx('无法估计 {0} 的区间。', 'The interval for {0} could not be estimated.', d))
  else if (ci && !test.twoside)
    notes.push(tx('{0} 的置信区间为双侧。', 'The interval for {0} is two-sided.', d))
  const results: pub.ResultTable = {
    id: 'test',
    title,
    sample: subject,
    confidence,
    headers: [
      simple ? tx('样本均值', 'Sample mean') : tx('均值差异', 'Mean difference'),
      tx('自由度', 'Degrees of freedom'),
      't',
      'p',
      tx('{0} {1}% CI', '{1}% CI for {0}', measure, confidence),
      'Cohen’s ' + d,
      ...(welch ? [] : [tx('{0} {1}% CI', '{1}% CI for {0}', d, confidence)]),
      'R²',
    ],
    rows: [
      [
        pub.value(estimate),
        welch ? pub.value(test.df) : test.df,
        pub.value(test.t),
        pub.probability(test.p, undefined, alpha),
        pub.openBounds(...test.ci),
        pub.value(test.cohenD),
        ...(welch ? [] : [ci ? pub.bounds(...ci) : '—']),
        pub.bounded(test.r2),
      ],
    ],
  }
  const descriptives: pub.ResultTable = {
    id: 'summary',
    title: tx('描述统计', 'Descriptive statistics'),
    sample: subject,
    headers: [
      request.kind === 'one' || request.kind === 'paired'
        ? tx('变量', 'Variable')
        : tx('组别', 'Group'),
      tx('均值', 'Mean'),
      tx('标准差', 'Standard deviation'),
      tx('样本量', 'Sample size'),
      tx('自由度', 'Degrees of freedom'),
    ],
    rows: summary.map(([avg, sd, df], i) => [names[i], pub.value(avg), pub.value(sd), df + 1, df]),
  }
  const report = `
## ${title}

${tx('{0}，{1}检验，α = {2}。{3}备择假设为{4} {5} {6}。', '{0}. {1}, α = {2}. {3}Alternative: {4} {5} {6}.', subject, directionNames()[alternative], proportionLabel(alpha), order, measure, hypotheses[alternative], expect)}

${pub.tableMarkdown(results)}${notes.length ? '\n\n' + notes.join(' ') : ''}

### ${descriptives.title}

${pub.tableMarkdown(descriptives)}
`
  return { report, tables: [results, descriptives] }
}
