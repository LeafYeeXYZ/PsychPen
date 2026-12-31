import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { advancedSemReport } from '../src/lib/calculates/advancedSemReport'
import { calculate } from '../src/lib/calculates/pipeline'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { setLanguage } from '../src/lib/locale'
import { bookItems, bookMarkdown, initialSettings, sections } from '../src/lib/publication/book'
import { sectionData } from '../src/lib/publication/content'
import { createWord } from '../src/lib/publication/word'
import { entryOf } from '../src/lib/records/archive'
import { parameters } from '../src/lib/records/parameters'
import { materialize, newStudy } from '../src/lib/records/recipe'
import { readSteps, writeSteps } from '../src/lib/records/transfer'
import { reportTables } from '../src/lib/reportMarkdown'
import { dataset } from './fixtures/datasets'
import { methodCases } from './fixtures/methods'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))

afterEach(() => setLanguage('zh'))

const fixture = methodCases[labels.ADVANCED_SEM]
const { cols, data } = await dataset(fixture.sample)
const { dataRows: rows, dataCols } = calculate(cols, data)
const signal = new AbortController().signal

// Rounded lavTestLRT values for the two small.msq models.
function checkDifference(tables: ReturnType<typeof reportTables>, chi: string, p: string) {
  const difference = tables.find((t) => t.header.includes('Δχ²'))
  if (!difference) throw new Error('未导出差异检验')
  expect(difference.rows[0][difference.header.indexOf('Δχ²')]).toContain(chi)
  expect(difference.rows[0][difference.header.indexOf('p')]).toContain(p)
}

it.each(['zh', 'en'] as const)(
  '复算后保留约束、比较与诊断，Markdown 和 Word 导出完整（%s）',
  async (language) => {
    setLanguage(language)
    const study = await newStudy(data, dataCols)
    const { tool, raw } = parameters(labels.ADVANCED_SEM, fixture.parameters)
    const output = await tool.execute(raw, { rows, cols: dataCols, signal })
    const { columns } = tool.resolve(raw, dataCols)
    const entry = entryOf(output, columns, study, rows, 'assistant')
    const [plan] = readSteps(writeSteps([entry]), study.recipe.source)
    const replay = parameters(labels[plan.method], plan.values)
    const restored = materialize(data, plan.recipe)
    const result = await replay.tool.execute(replay.raw, {
      rows: restored.dataRows,
      cols: restored.dataCols,
      signal,
    })
    expect(result.values).toEqual(output.values)
    expect(result.report).toBe(entry.report)

    const content = sections(bookItems([entry]), initialSettings, study)
    const markdown = bookMarkdown(content, initialSettings, new Map())
    const docx = createWord({
      ...initialSettings,
      style: initialSettings,
      sections: content.map((s) => sectionData(s)),
    })
    const xml = strFromU8(unzipSync(docx)['word/document.xml'])
    const required =
      language === 'zh'
        ? ['标准化 EPC', '相等约束的 Score 检验', '模型隐含协方差矩阵', '标准化残差矩阵']
        : [
            'Standardized EPC',
            'Score tests for equality constraints',
            'Model-implied covariance matrix',
            'Standardized residual matrix',
          ]
    for (const text of [entry.report, markdown, xml]) {
      for (const name of [...required, 'M2 − M1', 'Δχ²', 'ΔBIC', 'F1 → jittery', 'F1 → nervous'])
        expect(text).toContain(name)
      expect(text).not.toMatch(/undefined|NaN/)
    }
    const tables = reportTables(markdown)
    expect(entry.report).toContain(
      language === 'zh' ? '只列参数表中的第二项' : 'only the second parameter is listed',
    )
    const score = tables.find((t) =>
      t.header.includes(language === 'zh' ? '释放参数' : 'Released parameter'),
    )
    expect(score?.rows).toHaveLength(1)
    expect(score?.rows[0][0]).toContain('F1 → nervous')
    checkDifference(tables, '.002', '.961')
    expect(tables.filter((t) => t.header.includes('MI'))).toHaveLength(2)
    const matrices = tables.filter((t) => t.header.includes('anxious'))
    expect(matrices).toHaveLength(6)
    for (const t of matrices) {
      expect(t.header.slice(1)).toEqual(t.rows.map((r) => r[0]))
      expect(t.rows).toHaveLength(6)
    }
  },
)

it.each(['MLR', 'WLSMV'])('%s 报告区分校正差异、阈值和 ML 诊断的适用范围', async (estimator) => {
  const models = fixture.parameters.models.replaceAll('"ML"', JSON.stringify(estimator))
  const text = await advancedSemReport(rows, { models }, signal)
  expect(text).toContain(estimator + ' 校正')
  expect(text).toContain('仅适用于 ML')
  expect(text).not.toMatch(/\| MI \||#### 相等约束|NaN|undefined/)
  if (estimator === 'WLSMV') {
    checkDifference(reportTables(text), '7.251', '.007')
    expect(text).toContain('阈值 anxious · t1')
    expect(text).toContain('Satorra (2000)')
    expect(text).not.toMatch(/AIC|BIC/)
  } else {
    checkDifference(reportTables(text), '.001', '.975')
    expect(text).toContain('Satorra–Bentler (2001)')
    expect(text).toContain('ΔAIC')
  }
})

const variables = ['x', 'm', 'y']
it('协方差输入显示派生参数、检验表达式和同自由度比较的省略理由', async () => {
  const moments = JSON.stringify({
    variables,
    n: 250,
    covariance: [
      [1, 0.5, 0.4],
      [0.5, 1, 0.6],
      [0.4, 0.6, 1],
    ],
  })
  const a = { lhs: 'm', op: '~', rhs: 'x', label: 'a' }
  const b = { lhs: 'y', op: '~', rhs: 'm', label: 'b' }
  const models = JSON.stringify([
    { name: 'A', estimator: 'ML', terms: [a, b], defined: { indirect: 'a*b' }, wald: ['a-b'] },
    { name: 'B', estimator: 'ML', terms: [a, { lhs: 'y', op: '~', rhs: 'x' }] },
  ])
  const { tool, raw } = parameters(labels.ADVANCED_SEM, { models, moments })
  const output = await tool.execute(raw, { rows, cols: dataCols, signal })
  const { columns } = tool.resolve(raw, dataCols)
  const study = await newStudy(data, dataCols)
  const entry = entryOf(output, columns, study, rows, 'assistant')
  expect(entry.inputRows).toBe(250)
  expect(columns).toEqual([])
  const text = entry.report
  for (const language of ['zh', 'en'] as const) {
    setLanguage(language)
    const [section] = sections(bookItems([entry]), initialSettings, study)
    const note = section.notes.join(' ')
    expect(note).toContain(
      language === 'zh' ? '样本协方差矩阵，N = 250' : 'sample covariance matrix, N = 250',
    )
    expect(note).not.toMatch(/筛选后|rows after filtering/)
  }
  expect(text).toContain('样本协方差矩阵，N = 250')
  expect(text).toContain('自由度相同')
  expect(text).toContain('Wald 联合检验')
  expect(text).toContain('a-b = 0')
  expect(text).not.toMatch(/排除|NaN|undefined/)
  const row = reportTables(text)
    .flatMap((t) => t.rows)
    .find((r) => r[0] === 'indirect = a*b')
  expect(row?.[1]).toContain('.300')
  expect(row?.[5]).toMatch(/^\[/)
})

it('Heywood 解指出方差异常变量，省略修正指数', async () => {
  const moments = JSON.stringify({
    variables,
    n: 200,
    covariance: [
      [1, 0.8, 0.7],
      [0.8, 1, 0.4],
      [0.7, 0.4, 1],
    ],
  })
  const models = JSON.stringify([{ name: 'M', estimator: 'ML', factors: { F: variables } }])
  const text = await advancedSemReport([], { models, moments }, signal)
  expect(text).toContain('Heywood 情况。x')
  expect(text).not.toContain('#### 修正指数')
})

it.each(['zh', 'en'] as const)('三个载荷共用标签时列出所有单项释放检验（%s）', async (language) => {
  setLanguage(language)
  const items = ['a', 'b', 'c', 'd']
  const moments = JSON.stringify({
    variables: items,
    n: 60,
    covariance: [
      [1, 0.72, 0.34, 0.33],
      [0.72, 1, 0.36, 0.34],
      [0.34, 0.36, 1, 0.25],
      [0.33, 0.34, 0.25, 1],
    ],
  })
  const models = JSON.stringify([
    {
      estimator: 'ML',
      factors: { F: items },
      terms: items.slice(1).map((rhs) => ({ lhs: 'F', op: '=~', rhs, label: 'eq' })),
    },
  ])
  const text = await advancedSemReport([], { models, moments }, signal)
  const score = reportTables(text).find((t) =>
    t.header.includes(language === 'zh' ? '释放参数' : 'Released parameter'),
  )
  expect(score?.rows).toHaveLength(3)
  const first = score?.rows.find((row) => row[0].includes('F → b'))
  expect(first?.[1]).toBe('eq')
  expect(first?.[2]).toContain('9.349')
  expect(first?.[4]).toContain('.002')
})
