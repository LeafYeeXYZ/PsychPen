import { readFile } from 'node:fs/promises'

import { describe, expect, it, vi } from 'vite-plus/test'

import { methodIndex } from '../scripts/methods'
import { practiceCsv } from '../scripts/practice'
import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { prepareRows, calculate } from '../src/lib/calculates/pipeline'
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
import { parseSheet } from '../src/lib/sheet'
import { englishExample, exampleText } from '../src/lib/sheet/exampleText'
import { analysisTools } from '../src/tools/funcs/statistics'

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

async function sample(name: 'practice' | 'mixed' | 'profiles', en = false) {
  const bytes =
    name === 'practice'
      ? new TextEncoder().encode(practiceCsv())
      : await readFile('public/datasets/' + name + '.csv')
  const sheet = await parseSheet(Uint8Array.from(bytes).buffer, 'csv')
  const { cols, data } = prepareRows(en ? englishExample(sheet.rows) : sheet.rows)
  const { dataCols, dataRows } = calculate(cols, data)
  return { cols: dataCols, rows: dataRows, study: await newStudy(data, dataCols) }
}

const data = {
  practice: await sample('practice'),
  mixed: await sample('mixed'),
  profiles: await sample('profiles'),
}
it('目录、稳定编号、操作说明、示例数据和工具入口同步', async () => {
  const zh = await readFile('docs/zh-CN/methods.md', 'utf8')
  expect(zh).toBe(methodIndex())
  const guide = await readFile('docs/methods.md', 'utf8')
  expect(guide).toBe(methodIndex('en'))
  for (const article of [zh, guide]) {
    expect(article.match(/^### /gm)).toHaveLength(Object.keys(labels).length)
    expect(article).not.toMatch(/`\{"|`[A-Z]+_[A-Z_]+`/)
  }
  expect(guide.replace('[中文]', '')).not.toMatch(/\p{Script=Han}/u)
  expect(data.practice.rows).toHaveLength(240)
  expect(Object.values(labels)).toHaveLength(48)
  expect(new Set(analysisTools.map((t) => t.method))).toEqual(new Set(Object.values(labels)))
  for (const label of Object.values(labels)) {
    const m = statistics[label]
    expect(m.shape && m.guide && m.summary && m.aliases).toBeTruthy()
    expect(m.enShape && m.enGuide && m.enSummary && m.title).toBeTruthy()
    expect(m.summary).not.toMatch(/[。！？；：，、…!?;:,.]$/)
    const tools = analysisTools.filter(
      (t) => t.method === label && t.schema.safeParse(m.parameters).success,
    )
    expect(tools, label).toHaveLength(1)
    const cols = data[m.sample].cols
    const resolved = tools[0].resolve(m.parameters, cols)
    expect(validateForm(label, resolved.values, cols)).toEqual(resolved)
  }
})

const structured = new Set<string>([
  labels.DESCRIPTION,
  labels.PEARSON_CORRELATION_TEST,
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
describe('逐项执行手册示例', () => {
  for (const [id, label] of Object.entries(labels)) {
    const m = statistics[label]
    it(
      label,
      async () => {
        const { rows, cols, study } = data[m.sample]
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

const english = {
  practice: await sample('practice', true),
  mixed: await sample('mixed', true),
  profiles: await sample('profiles', true),
}

describe('同一份示例数据切换报告语言', () => {
  for (const [id, label] of Object.entries(labels)) {
    it(
      label,
      async () => {
        const m = statistics[label]
        const input: unknown = JSON.parse(exampleText(JSON.stringify(m.parameters)))
        const { rows, cols, study } = english[m.sample]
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
