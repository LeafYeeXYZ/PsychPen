import { readFile } from 'node:fs/promises'

import { afterAll, describe, expect, it, vi } from 'vite-plus/test'

import { methodIndex } from '../scripts/methods'
import { practiceCsv } from '../scripts/practice'
import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { prepareRows, calculate } from '../src/lib/calculates/pipeline'
import { buildProfileReport, profileInput } from '../src/lib/calculates/profileReport'
import { closeR } from '../src/lib/calculates/r/runtime'
import { engineFor } from '../src/lib/calculates/task'
import { statistics, STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/methods'
import { bookItems } from '../src/lib/publication/book'
import { tableMarkdown } from '../src/lib/publication/table'
import { entryOf } from '../src/lib/records/archive'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { parseSheet } from '../src/lib/sheet'
import { examples } from '../src/lib/sheet/load'
import { analysisTools } from '../src/tools/funcs/statistics'

// Node 没有浏览器 Worker，直接执行相同的计算函数。
vi.mock(import('../src/lib/calculates/runMixed'), () => import('./fixtures/mixed'))
vi.mock(import('../src/lib/calculates/runFactors'), () => import('./fixtures/factors'))
vi.mock(import('../src/lib/calculates/runBootstrap'), () => import('./fixtures/bootstrap'))
vi.mock(import('../src/lib/calculates/runMediation'), () => ({
  runMediation: (input) => Promise.resolve(buildMediationReport(input)),
}))
vi.mock(import('../src/lib/calculates/runProfiles'), () => ({
  profileReport: (rows, opt) => Promise.resolve(buildProfileReport(profileInput(rows, opt))),
}))

async function sample(name: keyof typeof examples) {
  const sheet = await parseSheet(
    Uint8Array.from(await readFile('public/' + name + '.csv')).buffer,
    'csv',
  )
  const { cols, data } = prepareRows(sheet.rows)
  const { dataCols, dataRows } = calculate(cols, data)
  return { cols: dataCols, rows: dataRows, study: await newStudy(data, dataCols) }
}

const data = {
  practice: await sample('practice'),
  mixed: await sample('mixed'),
  profiles: await sample('profiles'),
}
afterAll(closeR)
it('目录、稳定编号、操作说明、示例数据和工具入口同步', async () => {
  expect(await readFile('docs/methods.md', 'utf8')).toBe(methodIndex())
  expect(await readFile('public/practice.csv', 'utf8')).toBe(practiceCsv())
  expect(Object.values(labels)).toHaveLength(48)
  expect(new Set(analysisTools.map((t) => t.method))).toEqual(new Set(Object.values(labels)))
  for (const label of Object.values(labels)) {
    const m = statistics[label]
    expect(m.shape && m.guide && m.summary && m.aliases).toBeTruthy()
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
describe('逐项执行手册示例', () => {
  for (const [id, label] of Object.entries(labels)) {
    const m = statistics[label]
    const online = ['cfa', 'lavaan'].includes(m.engine)
    it.runIf(!online || process.env.TEST_WEBR_PACKAGES === '1')(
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
        const entry = entryOf(output, columns, study, rows, 'assistant', engineFor(signal))
        expect(entry.method).toBe(id)
        expect(entry.report.trim()).not.toHaveLength(0)
        expect(entry.report).not.toMatch(/undefined|NaN/)
        expect(entry.engine.startsWith('R version ')).toBe(
          !['native', 'omega', 'worker'].includes(m.engine),
        )
        expect(!!entry.tables?.length).toBe(structured.has(label))
        const items = bookItems([entry])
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
      90000,
    )
  }
})
