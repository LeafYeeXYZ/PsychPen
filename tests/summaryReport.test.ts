import { afterEach, expect, it } from 'vite-plus/test'

import { summaryMethods, summaryReport, type SummaryOptions } from '../src/lib/calculates/summary'
import { setLanguage } from '../src/lib/locale'
import { sheetText } from '../src/lib/publication/book'
import { reportTables } from '../src/lib/reportMarkdown'

const signal = new AbortController().signal
const a = { n: 24, mean: 6.1, sd: 1.7 }
const b = { n: 32, mean: 4.7, sd: 2.3 }
const groups = [a, b, { n: 19, mean: 4, sd: 2 }]
const examples: SummaryOptions[] = [
  { method: 'oneT', ...a, mu: 5 },
  { method: 'independentT', a, b },
  { method: 'welchT', a, b },
  { method: 'pairedT', n: 25, meanDiff: 2, sdDiff: 4 },
  { method: 'oneZ', n: 24, mean: 6.1, sigma: 2 },
  { method: 'independentZ', a: { n: 24, mean: 6.1, sigma: 2 }, b: { n: 32, mean: 4.7, sigma: 3 } },
  { method: 'anova', groups },
  { method: 'welchAnova', groups },
  { method: 'pearson', n: 40, r: -0.3 },
  { method: 'mean', ...a },
  { method: 'difference', a, b },
  { method: 'variance', n: 10, sd: 2 },
  { method: 'sd', n: 10, sd: 2 },
  { method: 'proportion', n: 10, successes: 0 },
]

afterEach(() => setLanguage('zh'))

it('中英文汇总报告不读取工作表，导出表格与报告对应', () => {
  expect(new Set(examples.map((v) => v.method))).toEqual(new Set(Object.keys(summaryMethods())))
  for (const lang of ['zh', 'en'] as const) {
    setLanguage(lang)
    for (const v of examples) {
      const result = summaryReport([], v, signal)
      expect(summaryReport([{ value: 999 }], v, signal)).toEqual(result)
      expect(result.report).toContain(summaryMethods()[v.method])
      if (lang === 'en') expect(JSON.stringify(result)).not.toMatch(/\p{Script=Han}/u)
      const parsed = reportTables(result.report)
      expect(parsed).toHaveLength(result.tables.length)
      for (const [i, t] of result.tables.entries()) {
        expect(parsed[i].header.map((s) => s.replace(/<\/?i>/g, ''))).toEqual(t.headers)
        expect(parsed[i].rows).toHaveLength(t.rows.length)
        for (const row of t.rows) expect(row).toHaveLength(t.headers.length)
      }
    }
  }
})

it('配对 t 的两种输入给出相同区间，保留可复制的未舍入数值', () => {
  const pair = { method: 'pairedT', n: 25, meanDiff: 2 } as const
  const direct = summaryReport([], { ...pair, sdDiff: 4 }, signal)
  const derived = summaryReport(
    [],
    { ...pair, pairedMode: 'correlation', sdA: 4, sdB: 4, r: 0.5 },
    signal,
  )
  expect(derived.tables).toEqual(direct.tables)
  expect(derived.report).toContain('<i>r</i> = .5')
  expect(derived.report).toContain('2.50')
  expect(derived.tables[1].headers[0]).toBe('Cohen’s dz')
  expect(derived.tables[1].rows[0][0]).toMatchObject({ value: 0.5 })
  expect(derived.tables[1].rows[0][1]).toMatchObject({ kind: 'interval' })
  expect(sheetText(derived.tables[0], true)).toContain('0.348881')
  expect(() => summaryReport([], { ...pair, sdA: 4, sdB: 4, r: NaN }, signal)).toThrow()
})

it('单侧检验保留方向，效应量区间为双侧，Welch 不套用等方差区间', () => {
  const one = summaryReport(
    [],
    { method: 'oneT', ...a, alternative: 'less', mu: 7, alpha: 0.1 },
    signal,
  )
  expect(one.report).toContain('μ ＜ 7')
  expect(one.report).toContain('90% 置信上限')
  expect(one.report).toContain('90% 双侧置信区间')
  const welch = summaryReport([], { method: 'welchT', a, b, alternative: 'greater' }, signal)
  expect(welch.report).toContain('95% 置信下限')
  expect(welch.report).toContain('合并标准差')
  expect(welch.tables[1].headers).toEqual(['Cohen’s d'])
  expect(summaryReport([], { method: 'anova', groups }, signal).tables[1].rows[0][1]).toMatchObject(
    { kind: 'interval' },
  )
  expect(summaryReport([], { method: 'welchAnova', groups }, signal).report).not.toContain('η²')
})

it('区间报告交代计算条件，Pearson 边界省略 Fisher 区间', () => {
  expect(summaryReport([], { method: 'difference', a, b }, signal).report).toContain('Welch')
  expect(summaryReport([], { method: 'difference', a, b, pooled: true }, signal).report).toContain(
    '等方差',
  )
  expect(summaryReport([], { method: 'proportion', n: 10, successes: 0 }, signal).report).toContain(
    'Wilson',
  )
  for (const input of [
    { n: 3, r: 0.2 },
    { n: 10, r: -1 },
  ]) {
    const result = summaryReport([], { method: 'pearson', ...input }, signal)
    expect(result.report).toContain('Fisher z 区间要求')
    expect(result.tables[0].confidence).toBeUndefined()
  }
  expect(() => summaryReport([], examples[0], AbortSignal.abort())).toThrow()
})
