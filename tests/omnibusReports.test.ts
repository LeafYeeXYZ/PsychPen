import { expect, it } from 'vite-plus/test'

import {
  cochranReport,
  medianReport,
  twoSampleKSReport,
} from '../src/lib/calculates/omnibusReports'

const grouped = { value: 'score', group: 'arm' }

it('Mood 分别报告完整记录数、并列值数与剔除后的检验人数', () => {
  const rows = [
    { arm: 'a|b', score: 1 },
    { arm: 'a|b', score: 2 },
    { arm: 'a|b', score: 2 },
    { arm: 'c', score: 2 },
    { arm: 'c', score: 3 },
    { arm: 'c', score: 4 },
    { arm: 'c' },
  ]
  const { report: lower, tables } = medianReport(rows, grouped)
  expect(tables[0].rows[0]).toEqual(['a|b', 3, 2, 3, 0])
  expect(lower).toContain('| a\\|b | 3 | 2 | 3 | 0 |')
  expect(lower).toContain('因缺失排除 1 条')
  expect(lower).toContain('期望频数小于 5')
  expect(medianReport(rows, { ...grouped, ties: 'above' }).report).toContain(
    '| a\\|b | 3 | 2 | 1 | 2 |',
  )
  const { report: omitted } = medianReport(rows, { ...grouped, ties: 'omit' })
  expect(omitted).toContain('| a\\|b | 3 | 2 | 1 | 0 |')
  expect(omitted).toContain('检验样本量为 3')
})

it('Cochran Q 按完整行识别事件，拒绝不一致的编码', () => {
  const options = { variables: ['a', 'b', 'c'], event: 'yes' }
  const rows = [
    { a: 'yes', b: 'no', c: 'yes' },
    { a: 'no', b: 'no', c: 'yes' },
    { a: 'unknown', b: 'yes' },
  ]
  const { report } = cochranReport(rows, options)
  expect(report).toContain('因缺失排除 1 条')
  expect(report).toContain('| a | 1 | 50.00% |')
  expect(report).toContain('| c | 2 | 100.00% |')
  expect(() => cochranReport(rows, { ...options, event: 'unknown' })).toThrow()
  expect(() => cochranReport([...rows, { a: 'yes', b: 'no', c: 'unknown' }], options)).toThrow()
  expect(() => cochranReport(rows, { ...options, variables: ['a', 'b', 'b'] })).toThrow()
})

it('双样本 KS 的单侧检验方向对应累积分布，按数值组名排序', () => {
  const rows = [
    { score: 4, arm: 10 },
    { score: 3, arm: 10 },
    { score: 1, arm: 2 },
    { score: 2, arm: 2 },
  ]
  const { report } = twoSampleKSReport(rows, { ...grouped, alternative: 'greater' })
  expect(report).toContain('| A | 2 | 2 |')
  expect(report).toContain('取值倾向于较小')
  expect(report).toContain('精确 <i>p</i> = .167')
  expect(report).toContain('<i>D</i> = 1.00')
  expect(twoSampleKSReport(rows, { ...grouped, alternative: 'less' }).report).toContain(
    '取值倾向于较大',
  )
  expect(() => twoSampleKSReport([...rows, { score: 1, arm: 4 }], grouped)).toThrow()
  expect(
    twoSampleKSReport(Array.from({ length: 50 }, () => rows).flat(), grouped).report,
  ).toContain('渐近 p 值')
})

it('极小 p 值在结论中只显示小于号', () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ arm: Number(i < 20), score: i }))
  for (const { report } of [twoSampleKSReport(rows, grouped), medianReport(rows, grouped)]) {
    expect(report).toContain('<i>p</i> < .001')
    expect(report).not.toContain('= <')
  }
})
