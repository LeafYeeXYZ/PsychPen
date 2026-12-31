import { expect, it } from 'vite-plus/test'

import { binomialReport, signReport } from '../src/lib/calculates/categoricalReports'

it('精确二项检验接受汇总频数和未出现的事件，拒绝错误类别与无效频数', () => {
  const options = { variable: 'group', event: 'pass', count: 'n', proportion: 0.6 }
  const rows = [{ group: 'pass', n: 3 }, { group: 'fail', n: 2 }, { group: 'pass' }]
  const report = binomialReport(rows, options)
  expect(report).toContain('60.00%')
  expect(report).toContain('因缺失排除 1 条')
  expect(binomialReport([rows[1]], options)).toContain('0.00%')
  expect(() => binomialReport(rows, { ...options, event: 'unknown' })).toThrow()
  expect(() => binomialReport([...rows, { group: 'x', n: 2 }], options)).toThrow()
  expect(() => binomialReport([{ group: 'pass', n: 1.5 }], options)).toThrow()
  expect(() => binomialReport([{ group: 'pass', n: 0 }], options)).toThrow()
})

it('符号检验按完整配对比较，单列使用指定值，全相等时不报告 p 值', () => {
  const data = [{ post: 4, pre: 3 }, { post: 2, pre: 2 }, { post: 5 }]
  const report = signReport(data, { variables: ['post', 'pre'] })
  expect(report).toContain('因缺失排除 1 条')
  expect(report).toContain('相等的有 1')
  expect(signReport(data, { variables: ['post'], expect: 3 })).toContain('高于3的有 2')
  expect(signReport([data[1]], { variables: ['post', 'pre'] })).not.toContain('精确 p')
  expect(() => signReport(data, { variables: ['pre', 'pre'] })).toThrow()
})
