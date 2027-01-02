import { expect, it } from 'vite-plus/test'

import { tTestReport } from '../src/lib/calculates/tTest'
import { formatCoefficient, markCoefficient, markS } from '../src/lib/utils'

it('回归方程只去除机器舍入产生的尾数，保留小斜率和大截距', () => {
  expect(formatCoefficient(2.0000000000000018)).toBe('2')
  expect(formatCoefficient(0.09999999999999984)).toBe('0.1')
  for (const value of [1.000000001, 7.397683937294e-10, 1700000000.000004]) {
    expect(Number(formatCoefficient(value))).toBe(value)
  }
  expect(markCoefficient(-1.4e-8, 0.0012)).toBe('<i>-1.400e-8**</i>')
})

it('接近正负一的统计量舍入后仍保留整数位', () => {
  expect(markS(0.9999)).toBe('<i>1.000</i>')
  expect(markS(-0.9999)).toBe('<i>-1.000</i>')
  expect(markS(-0.5)).toBe('<i>-.500</i>')
  expect(markS(-0.0001)).toBe('<i>.000</i>')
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
