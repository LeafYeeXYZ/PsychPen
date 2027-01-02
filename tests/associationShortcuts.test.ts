import { expect, it } from 'vite-plus/test'

import {
  kendallWReport,
  phiReport,
  pointBiserialReport,
} from '../src/lib/calculates/associationShortcuts'

it('点二列相关用完整记录按数值顺序编码，并随置信水平显示区间', () => {
  const data = [{ x: 4, g: 10 }, { x: 1, g: 2 }, { x: 5, g: 10 }, { x: 2, g: 2 }, { g: 12 }]
  const { report: result } = pointBiserialReport(data, { value: 'x', group: 'g', alpha: 0.1 })
  expect(result).toContain('90% Fisher')
  expect(result).toContain('因缺失排除 1 条')
  expect(result).toContain('| 2 | 0 | 2 |')
  expect(result).toContain('| 10 | 1 | 2 |')
  expect(result).toContain('“10”组的“x”均值更高')
  expect(result).toContain('.95')
  expect(pointBiserialReport(data.slice(0, 3), { value: 'x', group: 'g' }).report).toContain(
    '至少需要四对',
  )
  const perfect = pointBiserialReport(
    [0, 1, 0, 1].map((g) => ({ g, x: g })),
    { value: 'x', group: 'g' },
  )
  expect(perfect.report).toContain('完全相关')
  expect(perfect.report).toContain('<i>p</i> < .001')
  expect(() => pointBiserialReport(data, { value: 'x', group: 'x' })).toThrow()
})

it('φ 报告分别列明行列编码、相关方向和稀疏表精确检验', () => {
  const data = [{ a: 'A', b: 1 }, { a: 'B', b: 0 }, { a: 'B', b: 0 }, { a: 'B' }]
  const { report: result } = phiReport(data, { row: 'a', column: 'b' })
  expect(result).toContain('| a × b | 0 = 0 | 1 = 1 |')
  expect(result).toContain('| 0 = A | 0 | 1 |')
  expect(result).toContain('-1.00')
  expect(result).toContain('优先查看 Fisher')
  expect(() => phiReport([...data, { a: 'C', b: 0 }], { row: 'a', column: 'b' })).toThrow()
})

it('Kendall W 按评分者列对完整对象编秩，注明恒定评分者', () => {
  const data = [
    { a: 2, b: 20, c: 3 },
    { a: 3, b: 30, c: 3 },
    { a: 1, b: 10, c: 3 },
    { a: 0, c: 3 },
  ]
  const report = kendallWReport(data, { variables: ['a', 'b'] })
  expect(report).toContain('2 名评分者对 3 个对象')
  expect(report).toContain('1.00')
  expect(report).toContain('χ²(2)')
  expect(report).toContain('因缺失排除 1 条')
  expect(kendallWReport(data, { variables: ['a', 'b', 'c'] })).toContain('其中 1 名评分者')
  expect(() => kendallWReport(data, { variables: ['a', 'a'] })).toThrow()
  expect(() => kendallWReport(data, { variables: ['a'] })).toThrow()
})
