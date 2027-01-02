import { expect, it } from 'vite-plus/test'

import {
  binomialReport,
  frequencyReport,
  signReport,
} from '../src/lib/calculates/categoricalReports'
import { sheetText } from '../src/lib/publication/book'

it('精确二项检验接受汇总频数和未出现的事件，拒绝错误类别与无效频数', () => {
  const options = { variable: 'group', event: 'pass', count: 'n', proportion: 0.6 }
  const rows = [{ group: 'pass', n: 3 }, { group: 'fail', n: 2 }, { group: 'pass' }]
  const { report } = binomialReport(rows, options)
  expect(report).toContain('60.00%')
  expect(report).toContain('因缺失排除 1 条')
  const none = binomialReport([rows[1]], options)
  expect(none.report).toContain('0.00%')
  const exact = sheetText(none.tables[0], true).split('\n')[1].split('\t')
  expect(exact).toHaveLength(6)
  expect(Number(exact[4])).toBe(0)
  expect(Number(exact[5])).toBeCloseTo(1 - Math.sqrt(0.025), 14)
  expect(() => binomialReport(rows, { ...options, event: 'unknown' })).toThrow()
  expect(() => binomialReport([...rows, { group: 'x', n: 2 }], options)).toThrow()
  expect(() => binomialReport([{ group: 'pass', n: 1.5 }], options)).toThrow()
  expect(() => binomialReport([{ group: 'pass', n: 0 }], options)).toThrow()
})

it('符号检验按完整配对比较，单列使用指定值，全相等时不报告 p 值', () => {
  const data = [{ post: 4, pre: 3 }, { post: 2, pre: 2 }, { post: 5 }]
  const { report, tables } = signReport(data, { variables: ['post', 'pre'] })
  expect(tables[0].title).toBe('符号检验')
  expect(report).toContain('因缺失排除 1 条')
  expect(report).toContain('相等的有 1')
  expect(signReport(data, { variables: ['post'], expect: 3 }).report).toContain('高于3的有 2')
  const noDifferences = signReport([data[1]], { variables: ['post', 'pre'] })
  expect(noDifferences.report).not.toContain('精确 p')
  expect(noDifferences.tables).toEqual([])
  expect(() => signReport(data, { variables: ['pre', 'pre'] })).toThrow()
})

it('极小显著性水平下显示足以区分检验决策的精确概率', () => {
  const { report } = binomialReport([{ group: 'pass', n: 12 }], {
    variable: 'group',
    event: 'pass',
    count: 'n',
    proportion: 0.5,
    alpha: 0.0001,
  })
  expect(report).toContain('π ≠ .5')
  expect(report).toContain('.0005')
  expect(report).not.toContain('< .001')
})

it('避免将低于 5 的期望频数舍入为 5', () => {
  const { report } = frequencyReport(
    [
      { group: 'A', n: 5 },
      { group: 'B', n: 5 },
    ],
    {
      variable: 'group',
      count: 'n',
      kind: 'custom',
      expected: [
        { category: 'A', weight: 4999 },
        { category: 'B', weight: 5001 },
      ],
    },
  )
  expect(report).toContain('最小期望频数为 4.999')
  expect(report).toContain('χ² 近似可能不可靠')
})
