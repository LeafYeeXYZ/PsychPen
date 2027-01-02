import { expect, it } from 'vite-plus/test'

import { signalDetectionReport } from '../src/lib/calculates/signalDetection'
import { sheetText } from '../src/lib/publication/book'
import { bounded } from '../src/lib/publication/table'

const input = { stimulus: 's', signal: 'target', response: 'r', yes: '1' }
const weighted = { ...input, count: 'n' }
const rows = [
  { s: 'target', r: 1, n: 14 },
  { s: 'target', r: 0, n: 5 },
  { s: 'noise', r: 1, n: 7 },
  { s: 'noise', r: 0, n: 17 },
]

it('汇总频数和逐试次分析一致，表格导出保留观测四率和指标精度', () => {
  const { tables, report } = signalDetectionReport([...rows, { s: 'noise', n: 2 }], weighted)
  const raw = signalDetectionReport(
    rows.flatMap((row) => Array(row.n).fill(row)),
    input,
  )
  expect(report).toContain('因缺失排除 1 条')
  expect(tables.map((table) => table.rows)).toEqual(raw.tables.map((table) => table.rows))
  expect(tables[1].rows[0]).toEqual([
    bounded(14 / 19),
    bounded(5 / 19),
    bounded(7 / 24),
    bounded(17 / 24),
  ])
  expect(sheetText(tables[0], true)).toContain('1.182162283477')
  expect(sheetText(tables[1], true)).toContain(String(7 / 24))
})

it('按被试和条件区分复合键，保留信号不全的组及极端值原始四率', () => {
  const grouped = [
    { ...rows[0], id: 'a|b', task: 'c' },
    { ...rows[3], id: 'a|b', task: 'c' },
    ...rows.map((r) => ({ ...r, id: 'a', task: 'b|c' })),
    { ...rows[1], id: 'z', task: 'c' },
    { ...rows[3], id: 'z', task: 'c', n: 0 },
    { ...rows[0], task: 'c' },
  ]
  const settings = { ...weighted, groups: ['id', 'task'] }
  const {
    tables: [indices, rates],
    report,
  } = signalDetectionReport(grouped, { ...settings, correction: 'none' })
  expect(indices.repeat).toBe(2)
  expect(indices.rows).toHaveLength(3)
  expect(indices.rows[0]).toEqual(['a|b', 'c', '—', '—', '—', 14, 17])
  expect(indices.rows[2]).toEqual(['z', 'c', '—', '—', '—', 5, 0])
  expect(rates.rows[0]).toEqual(['a|b', 'c', bounded(1), bounded(0), bounded(0), bounded(1)])
  expect(report).toContain('a\\|b')
  expect(report).toContain('只列试次数')
  expect(report).toContain('因缺失排除 1 条')
  expect(report).toContain('未校正')
  const corrected = signalDetectionReport(grouped, settings)
  expect(corrected.tables[0].rows[0][2]).toMatchObject({ kind: 'stat' })
  expect(corrected.tables[0].rows[1]).toEqual(indices.rows[1])
  expect(corrected.tables[1].rows).toEqual(rates.rows)
  expect(corrected.report).toContain('半个试次')
})

it('允许所有试次都回答无的任务，明确标记未观测到的原值', () => {
  const result = signalDetectionReport([rows[1], rows[3]], { ...weighted, correction: 'loglinear' })
  expect(result.report).toContain('均计为“无”')
  expect(result.report).toContain('对数线性校正')
  expect(result.tables[1].rows[0]).toEqual([bounded(0), bounded(1), bounded(0), bounded(1)])
})

it('拒绝无效的编码、重复变量、单一刺激、非二分类数据和无效频数', () => {
  expect(() => signalDetectionReport(rows, { ...input, signal: 'x' })).toThrow()
  expect(() => signalDetectionReport(rows, { ...input, yes: 'x' })).toThrow()
  expect(() => signalDetectionReport(rows, { ...input, groups: ['r'] })).toThrow()
  expect(() => signalDetectionReport(rows.slice(0, 2), input)).toThrow()
  expect(() => signalDetectionReport([...rows, { s: 'third', r: 1 }], input)).toThrow()
  expect(() => signalDetectionReport([...rows, { s: 'target', r: 2 }], input)).toThrow()
  for (const n of [-1, 1.5, Number.MAX_SAFE_INTEGER]) {
    expect(() => signalDetectionReport([...rows, { ...rows[0], n }], weighted)).toThrow()
  }
})
