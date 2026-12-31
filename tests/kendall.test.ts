import { expect, it } from 'vite-plus/test'

import { kendallAnalysis } from '../src/lib/calculates/categoricalReports'

it('Kendall 矩阵使用完整行，逐对识别并列值并校正概率', () => {
  const rows = [
    { a: 1, b: 4, c: 1 },
    { a: 2, b: 3, c: 1 },
    { a: 3, b: 2, c: 2 },
    { a: 4, b: 1, c: 2 },
    { a: 5, b: 6 },
  ]
  const {
    tables: [matrix, pairs],
    report,
  } = kendallAnalysis(rows, { variables: ['a', 'b', 'c'], correction: 'bonferroni' })
  expect(matrix.n).toBe(4)
  expect(matrix.rows[0][2]).toMatchObject({ value: -1 })
  expect(pairs.rows[0][3]).toMatchObject({ value: 1 / 12 })
  expect(pairs.rows[0][5]).toMatchObject({ value: 0.25 })
  expect(report).toContain('精确置换')
  expect(report).toContain('正态近似')
  expect(report).not.toContain('Spearman')
})
