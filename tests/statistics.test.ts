import { expect, it } from 'vite-plus/test'

import { tTestReport } from '../src/lib/calculates/tTest'
import {
  formatCoefficient,
  formatPair,
  inlineP,
  markBounded,
  markCoefficient,
  markP,
  markS,
} from '../src/lib/utils'

it('回归方程只去除机器舍入产生的尾数，保留小斜率和大截距', () => {
  expect(formatCoefficient(2.0000000000000018)).toBe('2')
  expect(formatCoefficient(0.09999999999999984)).toBe('0.1')
  for (const value of [1.000000001, 7.397683937294e-10, 1700000000.000004]) {
    expect(Number(formatCoefficient(value))).toBe(value)
  }
  expect(markCoefficient(-1.4e-8, 0.0012)).toBe('-1.400e-8<sup>**</sup>')
})

it('统计量按取值范围使用前导零，避免舍入为零或边界值', () => {
  expect(markS(0.9999)).toBe('0.9999')
  expect(markS(-0.9999)).toBe('-0.9999')
  expect(markS(-0.5)).toBe('-0.50')
  expect(markS(-0.0001)).toBe('-0.0001')
  expect(markBounded(-0.5)).toBe('-.50')
  expect(formatPair(0.39996, 0.40001, 3, true)).toEqual(['.39996', '.40001'])
  expect(markBounded(0.9999999999999999)).toBe('1.00')
})

it('p 值的显示保留阈值关系，行文中只显示一次比较符号', () => {
  expect(markP(0.04996)).toBe('.04996')
  expect(markP(0.05)).toBe('.050')
  expect(markP(0.05004)).toBe('.05004')
  expect(markP(0.02499, 0.025)).toBe('.02499')
  expect(markP(0, 0.000123)).toBe('< .000123')
  expect(inlineP(0.0009)).toBe('<i>p</i> < .001')
  expect(inlineP(0.001)).toBe('<i>p</i> = .001')
})

const x = [1, 3, 4, 7, 8, 11, 13, 16]
const y = [2, 2, 5, 9, 5, 14, 10, 17]
it('报告中明确标注配对方向与单侧区间', () => {
  const rows = x.map((a, i) => ({ a, b: y[i] }))
  const { report } = tTestReport(rows, {
    kind: 'paired',
    variable1: 'a',
    variable2: 'b',
    alpha: 0.05,
    alternative: 'less',
    expect: 0,
  })
  expect(report).toContain('均值差按“a”减“b”计算')
  expect(report).toContain('左尾')
  expect(report).toContain('(−∞,')
  expect(report).not.toMatch(/NaN|Infinity/)
})
