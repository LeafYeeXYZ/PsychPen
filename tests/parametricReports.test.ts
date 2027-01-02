import { expect, it } from 'vite-plus/test'

import {
  independentZReport,
  oneSampleZReport,
  varianceRatioReport,
  varianceReport,
} from '../src/lib/calculates/parametricReports'
import { sheetText } from '../src/lib/publication/book'

const rows = [{ x: 2, g: 10 }, { x: 3, g: 2 }, { x: 4, g: 10 }, { x: 7, g: 2 }, { g: 2 }]
const groups = { value: 'x', group: 'g' }

it('Z 检验按已知总体标准差计算，保留单侧区间与实际组别顺序', () => {
  const { report: single } = oneSampleZReport(rows, {
    variable: 'x',
    sigma: 2,
    expect: 3,
    alternative: 'less',
    alpha: 0.1,
  })
  expect(single).toContain('μ ＜ 3')
  expect(single).toContain('90%')
  expect(single).toContain('(−∞,')
  expect(single).toContain('因缺失排除 1 条')
  const { report: independent, tables } = independentZReport(rows, {
    ...groups,
    sigma1: 1,
    sigma2: 2,
    alternative: 'greater',
  })
  expect(independent).toContain('“2”减“10”')
  expect(independent).toContain('μ₁ − μ₂ ＞ 0')
  expect(independent).toContain('+∞)')
  expect(independent).toContain('| 2 | 2 | <i>5.000</i> | 1 |')
  const values = sheetText(tables[0], true).split('\n')[1].split('\t')
  expect(Number(values[2])).toBeCloseTo(Math.sqrt(2.5), 14)
  expect(values.at(-1)).toBe('+∞')
  expect(sheetText(tables[1], true).split('\n').slice(1)).toEqual(['2\t2\t5\t1', '10\t2\t3\t2'])
  expect(() =>
    independentZReport(rows.slice(0, 2), { ...groups, sigma1: 1, sigma2: 1 }),
  ).not.toThrow()
  expect(() => independentZReport(rows, { ...groups, sigma1: 0, sigma2: 1 })).toThrow()
})

it('方差检验区分样本方差比和 F 统计量，拒绝无效假设和分组', () => {
  const { report: single } = varianceReport(rows, { variable: 'x', expect: 2 })
  expect(single).toContain('σ² ≠ 2')
  expect(single).toContain('χ²')
  const { report: ratio } = varianceRatioReport(rows, { ...groups, expect: 2 })
  expect(ratio).toContain('“2”的方差除以“10”的方差')
  expect(ratio).toContain('| <i>4.000</i> | σ₁² / σ₂² ≠ 2 | <i>2.000</i> | 1 | 1 |')
  expect(() => varianceReport(rows, { variable: 'x', expect: 0 })).toThrow()
  expect(() => varianceRatioReport(rows, { ...groups, expect: -1 })).toThrow()
  expect(() => varianceRatioReport(rows, { ...groups, group: 'x' })).toThrow()
  expect(() => varianceRatioReport(rows.slice(0, 2), groups)).toThrow()
})
