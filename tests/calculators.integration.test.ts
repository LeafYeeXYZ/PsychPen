import { afterEach, expect, it } from 'vite-plus/test'

import { calculationOf } from '../src/hooks/useAnalysisState'
import { TOOLS_VIEW_SUB_PAGES_LABELS as tools } from '../src/hooks/useNav'
import { effectsReport } from '../src/lib/calculates/effects'
import { summaryReport } from '../src/lib/calculates/summary'
import { setLanguage } from '../src/lib/locale'
import { bookMarkdown, sections, sheetText } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { calculationCoverage } from './fixtures/methodCoverage'
import { calculationCases } from './fixtures/methods'

afterEach(() => setLanguage('zh'))

it('汇总输入工具关联库入口与固定参考用例', async () => {
  const api = await import('psychpen')
  expect(Object.keys(calculationCoverage)).toEqual(Object.keys(calculationCases))
  for (const [{ reason }, key] of Object.values(calculationCoverage)) {
    expect(reason.trim()).toBeTruthy()
    expect(typeof api[key]).toBe('function')
  }
})

it.each(['zh', 'en'] as const)('无工作表时合并配对检验及效应量并导出 · %s', (lang) => {
  setLanguage(lang)
  const signal = new AbortController().signal
  const summary = summaryReport([], calculationCases.SUMMARY, signal)
  const effects = effectsReport([], calculationCases.EFFECTS, signal)
  const input = [calculationOf(tools.SUMMARY, summary), calculationOf(tools.EFFECTS, effects)]
  expect(input.map((item) => item.title)).toEqual([
    summary.tables[0].title,
    effects.tables[0].title,
  ])
  expect(input.every((item) => item.study === null)).toBe(true)
  const content = sections(input)
  expect(content).toHaveLength(2)
  const markdown = bookMarkdown(content, new Map())
  expect(markdown).toMatch(/2\.5/)
  expect(markdown).toContain('<i>.500</i>')
  expect(markdown).not.toMatch(/NaN|undefined|N = 25/)
  if (lang === 'en') expect(markdown).not.toMatch(/\p{Script=Han}/u)
  const blocks = wordBlocks(content.map((section) => sectionData(section)))
  expect(blocks.filter((b) => b.kind === 'grid')).toHaveLength(
    summary.tables.length + effects.tables.length,
  )
  const row = sheetText(effects.tables[0], true).split('\n')[1].split('\t')
  expect(row).toHaveLength(4)
  expect(Number(row[1])).toBe(0.5)
  expect(Number(row[2])).toBeLessThan(0.5)
  expect(Number(row[3])).toBeGreaterThan(0.5)
})
