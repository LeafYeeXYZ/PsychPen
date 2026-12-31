import { readFile } from 'node:fs/promises'

import { describe, expect, it, vi } from 'vite-plus/test'

import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { calculate } from '../src/lib/calculates/pipeline'
import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'
import { setLanguage } from '../src/lib/locale'
import { statistics, STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods'
import { drawPlot } from '../src/lib/plots/draw'
import { plotSchema } from '../src/lib/plots/schema'
import { bookItems, sections, initialSettings, bookMarkdown } from '../src/lib/publication/book'
import { reportFigure } from '../src/lib/publication/chart'
import { wordBlocks, sectionData } from '../src/lib/publication/content'
import { coefficientChart, linkedPlot } from '../src/lib/publication/linked'
import { tableMarkdown } from '../src/lib/publication/table'
import { entryOf } from '../src/lib/records/archive'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { analysisTools } from '../src/tools/funcs/statistics'
import { dataset } from './fixtures/datasets'
import { methodCoverage } from './fixtures/methodCoverage'
import { methodCases, samples } from './fixtures/methods'

// Node lacks browser Workers, so the fixtures invoke the same computations directly.
vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
vi.mock(import('../src/lib/calculates/runFactors'), () => import('./fixtures/factors'))
vi.mock(import('../src/lib/calculates/runBootstrap'), () => import('./fixtures/bootstrap'))
vi.mock(import('../src/lib/calculates/runMediation'), () => ({
  runMediation: (input) => Promise.resolve(buildMediationReport(input)),
}))
vi.mock(import('../src/lib/calculates/runProfiles'), () => ({
  profileReport: (rows, opt) => Promise.resolve(buildProfileReport(profileInput(rows, opt))),
}))

const datasets = Object.fromEntries(
  await Promise.all(
    Array.from(samples, async (name) => {
      const { cols, data } = await dataset(name)
      const { dataCols, dataRows } = calculate(cols, data)
      return [
        name,
        { cols: dataCols, rows: dataRows, study: await newStudy(data, dataCols) },
      ] as const
    }),
  ),
)

it('每个统计入口都有公开 API、双语 API 说明和公开基准或豁免理由', async () => {
  const psychpen = await import('psychpen')
  expect(Object.keys(methodCoverage).toSorted()).toEqual(Object.keys(labels).toSorted())
  const readme = await readFile('packages/psychpen/README.md', 'utf8')
  expect(Number(readme.match(/(\d+) statistical methods\b/)?.[1])).toBe(Object.keys(labels).length)
  const rates = await readFile(
    'packages/psychpen/benchmarks/results/package-pass-rates.csv',
    'utf8',
  )
  const benchmarks = new Set(
    rates
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(',')[0]),
  )
  for (const [id, [benchmark, ...apis]] of Object.entries(methodCoverage)) {
    if (typeof benchmark === 'object' && 'reason' in benchmark) {
      expect(benchmark.reason.trim(), id).not.toBe('')
    } else {
      for (const name of [benchmark].flat()) expect(benchmarks, id).toContain(name)
    }
    for (const api of apis) expect(typeof psychpen[api], id + ' · ' + api).toBe('function')
  }
  for (const path of ['api.md', 'zh-CN/api.md']) {
    const guide = await readFile('packages/docs/content/' + path, 'utf8')
    const documented = new Set(
      [...guide.matchAll(/^\| +`(\w+)`[^|\n]*\| *[^\s|]/gm)].map((m) => m[1]),
    )
    for (const [id, [, ...apis]] of Object.entries(methodCoverage))
      for (const api of apis) expect(documented, path + ' · ' + id).toContain(api)
  }
})

it('目录、稳定编号、操作说明和工具入口同步', () => {
  expect(Object.keys(methodCases).toSorted()).toEqual(Object.values(labels).toSorted())
  expect(new Set(analysisTools.map((t) => t.method))).toEqual(new Set(Object.values(labels)))
  for (const label of Object.values(labels)) {
    const m = statistics[label]
    const fixture = methodCases[label]
    expect(m.shape && m.guide && m.summary && m.aliases).toBeTruthy()
    expect(m.enShape && m.enGuide && m.enSummary && m.title).toBeTruthy()
    expect(m.enGuide).not.toMatch(/\p{Script=Han}/u)
    expect(m.summary).not.toMatch(/[。！？；：，、…!?;:,.]$/)
    const tools = analysisTools.filter(
      (t) => t.method === label && t.schema.safeParse(fixture.parameters).success,
    )
    expect(tools, label).toHaveLength(1)
    const cols = datasets[fixture.sample].cols
    const resolved = tools[0].resolve(fixture.parameters, cols)
    expect(validateForm(label, resolved.values, cols)).toEqual(resolved)
  }
})

const structured = new Set<string>([
  labels.DESCRIPTION,
  labels.PEARSON_CORRELATION_TEST,
  labels.KENDALL,
  labels.SPEARMAN,
  labels.PARTIAL_CORRELATION,
  labels.ONE_LINEAR_REGRESSION,
  labels.MULTI_LINEAR_REGRESSION,
  labels.BLOCK_REGRESSION,
  labels.MODERATION,
  labels.SIMPLE_MEDIATOR_TEST,
  labels.MULTIPLE_MEDIATION,
  labels.MODERATED_MEDIATION,
])
const withPlot = new Set([
  'PEARSON_CORRELATION_TEST',
  'SPEARMAN',
  'ONE_SAMPLE_T_TEST',
  'PEER_SAMPLE_T_TEST',
  'WILCOXON',
  'FRIEDMAN',
  'PEER_ANOVA',
  'MIXED_ANOVA',
  'TWO_SAMPLE_T_TEST',
  'WELCH_T_TEST',
  'ONE_WAY_ANOVA',
  'WELCH_ANOVA',
  'MANN_WHITNEY',
  'KRUSKAL_WALLIS',
  'ONE_LINEAR_REGRESSION',
  'MODERATION',
])
describe('逐项验证统计分析与报告', () => {
  for (const [id, label] of Object.entries(labels)) {
    const m = methodCases[label]
    it(
      label,
      async () => {
        const { rows, cols, study } = datasets[m.sample]
        const tool = analysisTools.find(
          (t) => t.method === label && t.schema.safeParse(m.parameters).success,
        )
        if (!tool) throw new Error(label)
        const signal = new AbortController().signal
        const output = await tool.execute(m.parameters, { rows, cols, signal })
        const { columns } = tool.resolve(m.parameters, cols)
        const entry = entryOf(output, columns, study, rows, 'assistant')
        expect(entry.method).toBe(id)
        expect(entry.report.trim()).not.toHaveLength(0)
        expect(entry.report).not.toMatch(/undefined|NaN/)
        expect(entry.report).not.toMatch(/TypeScript|webR|Worker|WebAssembly/i)
        expect(!!entry.tables?.length).toBe(structured.has(label))
        const items = bookItems([entry])
        const link = linkedPlot(entry)
        expect(!!link).toBe(withPlot.has(id))
        if (link) {
          const figure = drawPlot(plotSchema.parse(link), rows, cols)
          expect(figure.table.length).toBeGreaterThan(1)
          expect(figure.description).not.toMatch(/NaN|undefined/)
        }
        const coefficient = coefficientChart(entry.tables)
        if (['BLOCK_REGRESSION', 'MULTI_LINEAR_REGRESSION', 'ONE_LINEAR_REGRESSION'].includes(id)) {
          expect(coefficient, id).toBeDefined()
          expect(items.find((item) => item.key.endsWith('/coefficients'))?.included).toBe(false)
        }
        if (coefficient)
          expect(reportFigure(coefficient).table.length).toBe(coefficient.coefficients.length + 1)
        expect(new Set(items.map((v) => v.key)).size).toBe(items.length)
        let position = -1
        for (const t of entry.tables ?? []) {
          expect(t.precision).toBe(3)
          expect(t.sample).toBeTruthy()
          expect(t.rows.every((r) => r.length === t.headers.length)).toBe(true)
          const offset = entry.report.indexOf(tableMarkdown(t), position + 1)
          expect(offset, t.title).toBeGreaterThan(position)
          position = offset
        }
      },
      10000,
    )
  }
})

describe('相同输入下切换报告语言', () => {
  for (const [id, label] of Object.entries(labels)) {
    it(
      label,
      async () => {
        const m = methodCases[label]
        const input = m.parameters
        const { rows, cols, study } = datasets[m.sample]
        const tool = analysisTools.find(
          (t) => t.method === label && t.schema.safeParse(input).success,
        )
        if (!tool) throw new Error(id)
        const { columns } = tool.resolve(input, cols)
        const signal = new AbortController().signal
        const run = async () => {
          const output = await tool.execute(input, { rows, cols, signal })
          const entry = entryOf(output, columns, study, rows, 'manual')
          const content = sections(
            bookItems([entry]).filter((i) => i.kind !== 'chart'),
            initialSettings,
            study,
          )
          const blocks = wordBlocks({
            title: initialSettings.title,
            note: '',
            style: initialSettings,
            sections: content.map((s) => sectionData(s)),
          })
          const markdown = bookMarkdown(content, initialSettings, new Map())
          const link = linkedPlot(entry)
          const coefficient = coefficientChart(entry.tables)
          const printed = JSON.stringify([
            link && drawPlot(plotSchema.parse(link), rows, cols),
            coefficient && reportFigure(coefficient),
            entry.report,
            entry.tables,
            entry.chart,
            markdown,
            blocks,
            await output.attachment?.text(),
          ])
          const grids = blocks.flatMap((b) =>
            b.kind === 'grid'
              ? [
                  {
                    width: b.headers.length,
                    values: b.rows.map((row) =>
                      row.filter((v) => /^[−+\-<>=.\d]/u.test(v) && !/\p{Letter}/u.test(v)),
                    ),
                  },
                ]
              : [],
          )
          return {
            printed,
            grids,
            chart: entry.chart?.series.map((s) => s.data),
            report: entry.report,
          }
        }
        try {
          const zh = await run()
          setLanguage('en')
          const en = await run()
          expect(en.grids).toEqual(zh.grids)
          expect(en.chart).toEqual(zh.chart)
          expect(en.report).not.toEqual(zh.report)
          expect(en.printed.match(/.{0,30}[\p{Script=Han}，。；：、（）].{0,35}/gu)).toBeNull()
          for (const { report } of [en, zh])
            expect(report).not.toMatch(
              /\b(?:undefined|NaN|TypeScript|webR|Worker|WebAssembly)\b|不能|不代表|仅供参考/i,
            )
        } finally {
          setLanguage('zh')
        }
      },
      10000,
    )
  }
})
