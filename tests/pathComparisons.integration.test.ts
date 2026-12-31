import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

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
import type { DataRow, Variable } from '../src/types'
import { dataset } from './fixtures/datasets'
import { constrainedPathsCase } from './fixtures/methods'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
afterEach(() => setLanguage('zh'))

const { cols, data } = await dataset('NeuroCog')
const signal = new AbortController().signal
const method = labels.STRUCTURAL_EQUATION_MODEL

async function checkExport(
  rows: DataRow[],
  options: object,
  expected: string[],
  columnsIn: Variable[] = cols,
) {
  const { dataRows, dataCols } = calculate(columnsIn, rows)
  const study = await newStudy(rows, dataCols)
  const { tool, raw } = parameters(method, options)
  const { columns } = tool.resolve(raw, dataCols)
  const output = await tool.execute(raw, { rows: dataRows, cols: dataCols, signal })
  const entry = entryOf(output, columns, study, dataRows, 'assistant')
  const [plan] = readSteps(writeSteps([entry]), study.recipe.source)
  expect(plan.values).toMatchObject(options)
  const restored = materialize(rows, plan.recipe)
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
    for (const value of expected) expect(text).toContain(value)
    expect(text).not.toMatch(/undefined|NaN/)
  }
  const tables = reportTables(markdown)
  for (const table of tables)
    for (const row of table.rows) expect(row).toHaveLength(table.header.length)
  return tables
}

it.each(['zh', 'en'] as const)(
  '部分路径相等、间接效应差与标准化区间可复算并导出（%s）',
  async (language) => {
    setLanguage(language)
    const zh = language === 'zh'
    const tables = await checkExport(data, { ...constrainedPathsCase, B: 100, seed: 14 }, [
      zh ? '路径相等约束检验' : 'Path equality tests',
      zh ? '标准化间接效应差' : 'Standardized indirect contrast',
      'Wald χ²',
      'Male · Speed → Attention − Female · Speed → Attention',
      'Female · Speed → Attention → Visual − Female · Speed → Memory → Visual',
      '100 / 100',
    ])
    const std = tables.find((t) => t.header.includes('Δβ'))
    expect(std?.rows).toHaveLength(2)
    expect(std?.rows[0].at(-1)).toMatch(/^\[/)
    expect(tables.filter((t) => t.header.includes('Boot SE'))).toHaveLength(2)
    const paths = tables.find((t) => t.header.includes(zh ? '标准化 β' : 'Standardized β'))
    expect(paths?.rows.some((r) => r[1] === 'Speed → Attention' && r.at(-1)?.startsWith('['))).toBe(
      true,
    )
  },
)

it.each(['zh', 'en'] as const)(
  '多组有序中介和二分类结局的报告、重放与导出（%s）',
  async (language) => {
    setLanguage(language)
    const rows = data.map((r) => ({
      ...r,
      Attention: Number(Number(r.Attention) >= 20) + Number(Number(r.Attention) >= 35),
      Visual: Number(Number(r.Visual) >= 30),
    }))
    const route = ['Speed', 'Attention', 'Visual']
    const options = {
      group: 'Sex',
      estimator: 'WLSMV',
      orderedOutcomes: ['Attention', 'Visual'],
      equations: [
        { outcome: 'Attention', predictors: ['Speed'] },
        { outcome: 'Visual', predictors: ['Speed', 'Attention'] },
      ],
      equalPaths: [
        [
          ['Speed', 'Attention', 'Male'],
          ['Speed', 'Attention', 'Female'],
        ],
      ],
      indirectContrasts: [
        { first: route, firstGroup: 'Female', second: route, secondGroup: 'Male' },
      ],
    }
    await checkExport(rows, options, [
      'Theta',
      'Satorra (2000)',
      language === 'zh' ? '潜在连续反应' : 'underlying continuous responses',
      'Female · Speed → Attention → Visual − Male · Speed → Attention → Visual',
      'Δβ',
    ])
  },
)

it('助手拒绝形状不完整的路径、重复约束和非内生的有序变量', async () => {
  const { dataRows, dataCols } = calculate(cols, data)
  const model = constrainedPathsCase
  expect(() => parameters(method, { ...model, equalPaths: [[['Speed']]] })).toThrow()
  expect(() => validateForm(method, { ...model, orderedOutcomes: ['Speed'] }, dataCols)).toThrow()
  const { tool, raw } = parameters(method, {
    ...model,
    equalPaths: [...model.equalPaths, ...model.equalPaths],
  })
  await expect(tool.execute(raw, { rows: dataRows, cols: dataCols, signal })).rejects.toThrow(
    '重复',
  )
})

it.each(['zh', 'en'] as const)(
  '多组有序测量指标按阈值等价拟合并检验结构路径（%s）',
  async (language) => {
    setLanguage(language)
    const bfi = await dataset('bfi')
    const settings = {
      group: 'gender',
      estimator: 'WLSMV',
      orderedOutcomes: ['E4'],
      factors: [{ name: 'F', items: ['N1', 'N2', 'N3', 'N4', 'N5'] }],
      equations: [{ outcome: 'E4', predictors: ['F'] }],
    }
    await checkExport(
      bfi.data,
      settings,
      [
        language === 'zh' ? '载荷和阈值相等' : 'loadings and thresholds are equal',
        'Theta',
        'Satorra (2000)',
        'Holm',
        'F → E4',
      ],
      bfi.cols,
    )
  },
)
