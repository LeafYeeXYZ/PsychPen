import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { cfaReport } from '../src/lib/calculates/cfaReport'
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
import { measurementCases, partialCfaCase as options } from './fixtures/methods'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
afterEach(() => setLanguage('zh'))

const signal = new AbortController().signal
const { cols, data } = await dataset(measurementCases.sample)
const { dataRows: rows, dataCols } = calculate(cols, data)
const method = labels.CFA

it.each(['zh', 'en'] as const)(
  '部分强等价的参照组、约束和效应量可回放与导出（%s）',
  async (language) => {
    setLanguage(language)
    const study = await newStudy(data, dataCols)
    const { tool, raw } = parameters(method, options)
    const { columns } = validateForm(method, options, dataCols)
    expect(columns).toEqual([...options.factors.flatMap(({ items }) => items), 'school'])
    const result = await tool.execute(raw, { rows, cols: dataCols, signal })
    expect(result.report).toBe(await cfaReport(rows, options, signal))
    const entry = entryOf(result, columns, study, rows, 'assistant')
    const [plan] = readSteps(writeSteps([entry]), study.recipe.source)
    expect(plan.values).toEqual(options)
    const restored = materialize(data, plan.recipe)
    const task = parameters(labels[plan.method], plan.values)
    const replay = await task.tool.execute(task.raw, {
      rows: restored.dataRows,
      cols: restored.dataCols,
      signal,
    })
    expect(replay.report).toBe(entry.report)
    const content = sections(bookItems([entry]), initialSettings, study)
    const markdown = bookMarkdown(content, initialSettings, new Map())
    const docx = createWord({
      ...initialSettings,
      style: initialSettings,
      sections: content.map((s) => sectionData(s)),
    })
    const xml = strFromU8(unzipSync(docx)['word/document.xml'])
    const expected =
      language === 'zh'
        ? ['参照组为 Pasteur', '部分强等价', '截距', '标准化差值']
        : [
            'Reference group is Pasteur',
            'partial scalar invariance',
            'Intercept',
            'Standardized difference',
          ]
    for (const text of [entry.report, markdown, xml]) {
      for (const key of [...expected, 'Grant-White', 'x3', 'Holm', '.893', '.057', '.145', '.098'])
        expect(text).toContain(key)
      expect(text).not.toMatch(/NaN|undefined/)
    }
    for (const table of reportTables(markdown))
      for (const row of table.rows) expect(row).toHaveLength(table.header.length)
  },
)

it('三组模型比较所有组别对，释放残差不影响强等价的标注', async () => {
  const groups = ['a', 'b', 'c']
  const sample = groups.flatMap((school, g) =>
    Array.from({ length: 16 }, (_, i) => {
      const bit = (j: number) => (i & (1 << j) ? 1 : -1)
      const factor = bit(0) + 0.5 * g
      return { school, x1: factor + bit(1), x2: factor + bit(2), x3: factor + bit(3) }
    }),
  )
  const report = await cfaReport(
    sample,
    {
      ...options,
      factors: [options.factors[0]],
      referenceGroup: 'b',
      invariance: 'strict',
      release: [{ group: 'a', item: 'x2', parameter: 'residual' }],
    },
    signal,
  )
  expect(report).toContain('部分严格等价')
  expect(report).not.toContain('部分强等价')
  for (const contrast of ['a − b', 'c − b', 'c − a'])
    expect(report.split('| ' + contrast + ' |')).toHaveLength(3)
  expect(report).toContain('参照组 b')
})

it('不能释放参照组的参数，不能把阈值序号写成零', async () => {
  const [term] = options.release
  const { tool, raw } = parameters(method, {
    ...options,
    release: [{ ...term, group: 'Pasteur' }],
  })
  await expect(tool.execute(raw, { rows, cols: dataCols, signal })).rejects.toThrow('非参照组')
  expect(() =>
    validateForm(
      method,
      {
        ...options,
        estimator: 'WLSMV',
        release: [{ ...term, parameter: 'threshold', threshold: 0 }],
      },
      dataCols,
    ),
  ).toThrow()
})

it('有序题明确阈值序号、校正检验和参照组尺度', async () => {
  const items = ['x4', 'x5', 'x6', 'x1']
  const ordered = rows.map((row) => ({
    school: row.school,
    ...Object.fromEntries(
      items.map((item) => [item, [2, 3, 4].filter((cut) => Number(row[item]) > cut).length]),
    ),
  }))
  const report = await cfaReport(
    ordered,
    {
      ...options,
      estimator: 'WLSMV',
      factors: [{ name: 'F', items }],
      release: [{ group: 'Grant-White', item: 'x6', parameter: 'threshold', threshold: 1 }],
    },
    signal,
  )
  expect(report).toContain('部分阈值等价')
  expect(report).toContain('Satorra (2000)')
  expect(report).toContain('| Grant-White | x6 | 第 1 个阈值 |')
  expect(report).toContain('参照组 Pasteur 的各因子标准差固定为 1')
  expect(report).not.toMatch(/NaN|undefined|拟合失败/)
})
