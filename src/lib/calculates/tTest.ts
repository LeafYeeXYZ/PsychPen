import type { DataRow } from '../../types'
import { tx, type Translate } from '../locale.ts'
import {
  type Alternative,
  OneSampleTTest,
  PeerSampleTTest,
  TwoSampleTTest,
  WelchTTest,
} from '../statistics'
import { markP, markS } from '../utils'
import { numericColumns, twoGroups } from './groups'
import { reportLabel } from './reportLabel'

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

function sample(rows: DataRow[], request: TRequest) {
  const { expect, alternative, alpha } = request
  switch (request.kind) {
    case 'one': {
      const [values] = numericColumns(rows, [request.variable])
      const test = new OneSampleTTest(values, expect, alternative, alpha)
      return {
        test,
        labels: [request.variable],
        title: '单样本T检验',
        subject: `变量“${reportLabel(request.variable)}”`,
      }
    }
    case 'paired': {
      const { variable1, variable2 } = request
      if (variable1 === variable2) throw new Error('请选择不同的配对变量')
      const labels = [variable1, variable2]
      const [a, b] = numericColumns(rows, labels)
      const test = new PeerSampleTTest(a, b, alternative, expect, alpha)
      return {
        test,
        labels,
        title: '配对样本T检验',
        subject: `变量“${reportLabel(variable1)}”与“${reportLabel(variable2)}”`,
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
        title: kind === 'welch' ? "不等方差T检验 (Welch's T Test)" : '独立样本T检验',
        subject: `变量“${reportLabel(dataVar)}”（按“${reportLabel(groupVar)}”分组）`,
      }
    }
  }
}

function interval([lo, hi]: [number, number]) {
  if (lo === Number.NEGATIVE_INFINITY) return `(−∞, ${markS(hi)}]`
  if (hi === Number.POSITIVE_INFINITY) return `[${markS(lo)}, +∞)`
  return `[${markS(lo)}, ${markS(hi)}]`
}

export function tTestReport(rows: DataRow[], request: TRequest) {
  const { alternative, alpha, expect } = request
  const { test, labels: names, title, subject } = sample(rows, request)
  const labels = names.map(reportLabel)
  const simple = 'mean' in test
  const measure = simple ? '均值' : '均值差'
  const estimate = simple ? test.mean : test.meanDiff
  const summary = simple
    ? [[test.mean, test.std, test.df]]
    : [
        [test.meanA, test.stdA, 'dfA' in test ? test.dfA : test.df],
        [test.meanB, test.stdB, 'dfB' in test ? test.dfB : test.df],
      ]
  const order = simple ? '' : `均值差按“${labels[0]}”减“${labels[1]}”计算。`
  const confidence = Number(((1 - alpha) * 100).toPrecision(12))
  return `
## ${title}

${subject}，${directionNames()[alternative]}检验，α = ${alpha}。${order}备择假设为${measure} ${hypotheses[alternative]} ${expect}。

| ${simple ? '样本均值' : '均值差异'} | 自由度 | t | p | ${confidence}%置信区间 | 效应量 (Cohen's d) | 测定系数 (R<sup>2</sup>) |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| ${markS(estimate)} | ${Number(test.df.toFixed(3))} | ${markS(test.t, test.p)} | ${markP(test.p)} | ${interval(test.ci)} | ${markS(test.cohenD)} | ${markS(test.r2)} |

### 描述统计

| ${request.kind === 'one' || request.kind === 'paired' ? '变量' : '组别'} | 均值 | 标准差 | 样本量 | 自由度 |
| :---: | :---: | :---: | :---: | :---: |
${summary.map(([avg, sd, df], i) => `| ${labels[i]} | ${markS(avg)} | ${markS(sd)} | ${df + 1} | ${df} |`).join('\n')}
`
}
