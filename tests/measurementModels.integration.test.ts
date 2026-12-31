import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import {
  advancedSemInput,
  semSettings,
  type AdvancedSemSettings,
} from '../src/lib/calculates/advancedSem'
import { advancedSemReport } from '../src/lib/calculates/advancedSemReport'
import { calculate } from '../src/lib/calculates/pipeline'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { setLanguage } from '../src/lib/locale'
import { bookItems, bookMarkdown, initialSettings, sections } from '../src/lib/publication/book'
import { sectionData } from '../src/lib/publication/content'
import { createWord } from '../src/lib/publication/word'
import { entryOf } from '../src/lib/records/archive'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { materialize, newStudy } from '../src/lib/records/recipe'
import { readSteps, writeSteps } from '../src/lib/records/transfer'
import { reportTables } from '../src/lib/reportMarkdown'
import { dataset } from './fixtures/datasets'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
afterEach(() => setLanguage('zh'))

const { cols, data } = await dataset('HS1939')
const { dataRows: rows, dataCols } = calculate(cols, data)
const signal = new AbortController().signal
const factors = { A: ['x1', 'x2', 'x3'], B: ['x4', 'x5', 'x6'], C: ['x7', 'x8', 'x9'] }
const methods = { U: ['x1', 'x4', 'x7'], V: ['x2', 'x5', 'x8'], W: ['x3', 'x6', 'x9'] }
const variables = Object.values(factors).flat()
const cfa = { kind: 'cfa', estimator: 'ML', factors, bootstrap: 100, seed: 2026 }
const esem = {
  kind: 'esem',
  estimator: 'ML',
  items: variables.slice(0, 8),
  factors: 3,
  outcome: 'x9',
}
const settings = (spec: object) => ({ models: JSON.stringify([spec]) })
const method = labels.ADVANCED_SEM

function population(kind: 'bifactor' | 'method' | 'mtmm') {
  const a = [11, 9, 12, 10, 12, 9, 11, 13, 10]
  const b = [5, 7, 4, 8, 6, 5, 4, 7, 6]
  const covariance = a.map((x, i) =>
    a.map((y, j) => {
      const traits = Math.floor(i / 3) === Math.floor(j / 3) ? 1 : kind === 'bifactor' ? 0 : 0.25
      const shared = kind === 'bifactor' || i % 3 === j % 3 ? 1 : kind === 'method' ? 0 : 0.125
      return (x * y * traits + b[i] * b[j] * shared) / 256 + (i === j ? 0.5 : 0)
    }),
  )
  return {
    ...settings({
      kind,
      factors,
      methods: kind === 'bifactor' ? undefined : methods,
      estimator: 'ML',
    }),
    moments: JSON.stringify({ variables, covariance, n: 512, divisor: 'n' }),
  }
}

async function replay(values: AdvancedSemSettings, expected: string[]) {
  const study = await newStudy(data, dataCols)
  const { tool, raw } = parameters(method, values)
  const output = await tool.execute(raw, { rows, cols: dataCols, signal })
  const { columns } = tool.resolve(raw, dataCols)
  expect(columns).toEqual(values.moments ? [] : variables)
  const entry = entryOf(output, columns, study, rows, 'assistant')
  expect(entry.inputRows).toBe(values.moments ? 512 : rows.length)
  const [plan] = readSteps(writeSteps([entry]), study.recipe.source)
  expect(plan.values).toEqual(values)
  const restored = materialize(data, plan.recipe)
  const task = parameters(labels[plan.method], plan.values)
  const result = await task.tool.execute(task.raw, {
    rows: restored.dataRows,
    cols: restored.dataCols,
    signal,
  })
  expect(result.report).toBe(entry.report)
  const content = sections(bookItems([entry]), initialSettings, study)
  const markdown = bookMarkdown(content, initialSettings, new Map())
  const docx = createWord({
    ...initialSettings,
    style: initialSettings,
    sections: content.map((s) => sectionData(s)),
  })
  const xml = strFromU8(unzipSync(docx)['word/document.xml'])
  for (const text of [entry.report, markdown, xml]) {
    for (const name of expected) expect(text).toContain(name)
    expect(text).not.toMatch(/undefined|NaN/)
  }
  for (const table of reportTables(markdown))
    for (const row of table.rows) expect(row).toHaveLength(table.header.length)
  return result.report
}

it.each(['zh', 'en'] as const)('测量模型使用同一组设置执行、回放及导出（%s）', async (language) => {
  setLanguage(language)
  const zh = language === 'zh'
  await replay(settings(cfa), [
    'CR 95% CI',
    'AVE 95% CI',
    'HTMT',
    '100 / 100',
    '.842',
    '.813',
    '.865',
    zh ? '得分确定性 FD' : 'Score determinacy FD',
  ])
  await replay(settings({ kind: 'secondOrder', factors, general: 'Higher' }), [
    'Higher → A',
    'HTMT',
    zh ? '二阶 CFA' : 'Second-order CFA',
  ])
  await replay(population('bifactor'), [
    'ωH',
    'ωHS',
    'I-ECV',
    'PUC',
    'G → x1',
    zh ? '构念可复制性 H' : 'Construct replicability H',
  ])
  for (const kind of ['method', 'mtmm'] as const) {
    const text = await replay(population(kind), [
      'U → x1',
      'A → x1',
      zh ? '方法效应' : 'Method effects',
    ])
    expect(text).not.toMatch(/HTMT|AVE|ωH|I-ECV|PUC|replicability|可复制性/)
  }
  const ordinary = await replay(settings(esem), [
    'Varimax',
    'F1 → x9',
    '22.897',
    zh ? '联合估计' : 'estimated jointly',
  ])
  const bifactor = await replay(settings({ ...esem, rotation: 'biquartimin' }), [
    'Bifactor-ESEM',
    'Bi-quartimin',
    'G → x9',
    '22.897',
  ])
  for (const text of [ordinary, bifactor]) expect(text).not.toMatch(/\| MI \||ωHS|HTMT/)
})

it('有序指标的组合信度明确潜在反应口径，不输出原始分数信度', async () => {
  const mood = await dataset('small.msq')
  const text = await advancedSemReport(
    mood.data,
    settings({
      kind: 'cfa',
      estimator: 'WLSMV',
      factors: { A: ['anxious', 'jittery', 'nervous'], B: ['calm', 'relaxed', 'at.ease'] },
    }),
    signal,
  )
  expect(text).toContain('潜在连续反应等权求和')
  expect(text).toContain('纳入 197 条完整记录')
  expect(text).toContain('.716')
  expect(text).not.toMatch(/原始 CR|NaN|undefined/)
})

it('解不恰当时不报告信效度', async () => {
  const text = await advancedSemReport(
    rows,
    settings({ kind: 'bifactor', estimator: 'ML', factors }),
    signal,
  )
  expect(text).toContain('不恰当')
  expect(text).not.toMatch(/ωH|\| CR \||PUC|I-ECV/)
})

it('只传递模型用到的列并校验跨模型和估计方法限制', () => {
  const sample = population('bifactor')
  expect(advancedSemInput(rows.slice(0, 1), settings(esem)).data).toEqual([
    Object.fromEntries(variables.map((v) => [v, rows[0][v]])),
  ])
  expect(semSettings(sample).numeric).toEqual([])
  for (const values of [
    { models: JSON.stringify([cfa, esem]) },
    { models: JSON.stringify([{ factors }, cfa]) },
    { ...settings(cfa), moments: sample.moments },
    settings({ ...cfa, bootstrap: 1 }),
    settings({ ...cfa, kind: 'mtmm' }),
    settings({ ...cfa, kind: 'bad' }),
    settings({ ...cfa, seed: -1 }),
    settings({ ...esem, outcome: 'x1' }),
    settings({ ...esem, estimator: 'WLSMV' }),
    settings({ ...esem, rotation: 'biquartimin', factors: 2 }),
    settings({ ...esem, outcome: 'unknown' }),
  ])
    expect(() => validateForm(method, values, dataCols)).toThrow()
})
