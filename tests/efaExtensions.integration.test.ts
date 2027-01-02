import { efa } from 'psychpen/factors'
import { openZip } from 'psychpen/zip'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { efaReport } from '../src/lib/calculates/efaReport'
import { efaSchema } from '../src/lib/calculates/efaSettings'
import { calculate } from '../src/lib/calculates/pipeline'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { setLanguage } from '../src/lib/locale'
import { bookMarkdown, sections, sheetText } from '../src/lib/publication/book'
import { sectionData } from '../src/lib/publication/content'
import { createWord } from '../src/lib/publication/word'
import { parameters } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { reportTables } from '../src/lib/reportMarkdown'
import { dataset } from './fixtures/datasets'
import { methodCases } from './fixtures/methods'

vi.mock(import('../src/lib/calculates/runFactors'), () => import('./fixtures/factors'))
afterEach(() => setLanguage('zh'))

const fixture = methodCases[labels.EFA]
const { variables } = fixture.parameters
const { cols, data } = await dataset(fixture.sample)
const { dataRows: rows, dataCols } = calculate(cols, data)
const signal = new AbortController().signal
const study = newStudy(data, dataCols)
const options = {
  variables,
  factors: 2,
  seed: 2026,
  iterations: 10,
  retention: ['map', 'ekc', 'vss'],
  vssMax: 2,
  scores: 'regression',
  crossLoading: 0.25,
}

it.each(['zh', 'en'] as const)(
  'EFA settings appear in both publication formats (%s)',
  async (language) => {
    setLanguage(language)
    const { tool, raw } = parameters(labels.EFA, {
      ...options,
      rotation: 'target',
      target: '* 0\n* 0\n* 0\n0 *\n0 *\n0 *',
      reference: '.1 -.8\n.1 -.7\n.1 -.9\n.7 .2\n.8 .1\n.9 .1',
      bootstrap: 20,
      confidence: 0.9,
    })
    const output = await tool.execute(raw, { rows, cols: dataCols, signal })
    const { columns } = tool.resolve(raw, dataCols)
    const entry = entryOf(output, columns, study, rows)
    expect(entry).not.toHaveProperty('attachment')
    expect(entry.chart).toEqual(output.chart)
    const content = sections([entry]).filter((s) => s.kind === 'markdown')
    const markdown = bookMarkdown(content, new Map())
    const docx = await createWord(content.map((s) => sectionData(s)))
    const xml = new TextDecoder().decode(await openZip(docx.buffer).read('word/document.xml'))
    const required =
      language === 'zh'
        ? ['因子得分权重', '主次差', '主因子一致率', '目标旋转', '旋转目标']
        : [
            'Factor score weights',
            'Gap',
            'Primary agreement',
            'Target (oblique)',
            'Rotation targets',
          ]
    for (const text of [entry.report, markdown, xml]) {
      expect(text).toContain('√2')
      const plain = text.replace(/<\/?[a-z][^>]*>/gi, '').replaceAll('&lt;', '<')
      expect(plain).toMatch(/Bartlett[^\n]*?p < \.001/)
      for (const name of [...required, 'Tucker', '90%', 'MAP', 'EKC', 'VSS 2', 'Bootstrap'])
        expect(text).toContain(name)
      expect(text).not.toMatch(/undefined|NaN|row,F1,F2/)
      if (language === 'en') expect(text).not.toMatch(/\p{Script=Han}/u)
    }
    const tables = reportTables(markdown.replaceAll(/<\/?i>/g, ''))
    const structured = entry.tables ?? []
    expect(structured.map((t) => t.headers)).toEqual(tables.map((t) => t.header))
    const pattern = structured.find((t) => t.headers.includes('MSA'))
    if (!pattern) throw new Error('Missing pattern matrix')
    expect(sheetText(pattern)).not.toMatch(/<\/?[ib]>/)
    const loading = pattern.rows
      .flat()
      .find((cell) => typeof cell === 'object' && cell.kind === 'formatted')
    if (typeof loading !== 'object' || loading.kind !== 'formatted')
      throw new Error('Missing highlighted loading')
    expect(sheetText(pattern, true)).toContain(String(loading.value))
    const intervals = structured.find((t) => t.headers.includes(required[2]))
    if (!intervals) throw new Error('Missing bootstrap intervals')
    expect(sheetText(intervals, true).split('\n')[0].split('\t')).toHaveLength(6)
    expect(tables.find((t) => t.header.includes('MAP'))?.rows).toHaveLength(variables.length)
    expect(tables.find((t) => t.header.includes('VSS 2'))?.rows).toHaveLength(2)
    expect(tables.find((t) => t.header.includes('Tucker'))?.rows).toHaveLength(2)
    const stability = tables.find((t) => t.header.includes(required[2]))
    expect(stability?.rows).toHaveLength(variables.length)
    expect(stability?.rows[0][2]).toMatch(/^\[/)
  },
)

it('keeps cross-loadings on the correct side of the chosen cutoff after rounding', async () => {
  const { tables } = await efaReport(rows, efaSchema.parse(options), signal)
  const secondary = tables.find((t) => t.headers.includes('次载荷'))?.rows[0][5]
  if (typeof secondary !== 'object' || !('value' in secondary)) throw new Error('Missing loading')
  const magnitude = Math.abs(secondary.value)
  const crossLoading = Number(magnitude.toFixed(3))
  const result = await efaReport(rows, efaSchema.parse({ ...options, crossLoading }), signal)
  const diagnostics = result.tables.find((t) => t.headers.includes('次载荷'))
  if (!diagnostics) throw new Error('Missing cross-loading diagnostics')
  const row = sheetText(diagnostics).split('\n')[1].split('\t')
  expect(Math.sign(Math.abs(Number(row[5])) - crossLoading)).toBe(
    Math.sign(magnitude - crossLoading),
  )
  expect(row[7]).toBe(magnitude >= crossLoading ? '是' : '否')
})

it.each(['regression', 'bartlett'] as const)(
  'CSV maps %s scores to the same complete cases as the fit',
  async (scores) => {
    const source = rows.filter((_, i) => i % 3 !== 2).toSpliced(1, 0, {}, { [variables[0]]: 1 })
    const result = await efaReport(source, efaSchema.parse({ ...options, scores }), signal)
    if (!result.attachment) throw new Error('Missing factor scores')
    const [header, ...lines] = (await result.attachment.text()).trim().split('\r\n')
    expect(header).toBe('row,F1,F2')
    const indices = source.flatMap((row, i) =>
      variables.every((key) => Number.isFinite(row[key])) ? [i] : [],
    )
    const values = lines.map((line) => line.split(',').map(Number))
    expect(values.map(([position]) => position)).toEqual(indices.map((i) => i + 1))
    expect(indices).not.toContain(1)
    expect(indices).not.toContain(2)
    const input = variables.map((key) => indices.map((i) => Number(source[i][key])))
    const expected = efa(input, { scores, factors: 2, iterations: 10, rotation: 'geominQ' })
    expect(values.map((row) => row.slice(1))).toEqual(expected.scores?.values)
  },
)

it.each(['mixed', true] as const)(
  'EFA with ordinal items uses permutation references (%s)',
  async (ordinal) => {
    setLanguage('en')
    const { tool, raw } = parameters(labels.EFA, {
      ...options,
      ordinal,
      ordinalItems: ordinal === 'mixed' ? variables.slice(0, 3) : undefined,
      parallel: 'permutation',
    })
    const { report, attachment, chart } = await tool.execute(raw, { rows, cols: dataCols, signal })
    expect(report).toContain('Valid draws 10 / 10')
    expect(report).toContain('category')
    expect(report).toContain('approximate')
    expect(report).not.toMatch(/independent normal datasets|undefined|NaN|\p{Script=Han}/u)
    expect(chart?.series[2].data).toHaveLength(variables.length)
    expect(await attachment?.text()).toMatch(/^row,F1,F2/)
    if (ordinal === 'mixed') {
      expect(report).toContain('polyserial')
      const matrix = reportTables(report).find((t) => t.header.slice(1).join() === variables.join())
      expect(matrix?.rows.map((row) => row[0])).toEqual(variables)
    }
  },
)

it.each([
  [12, '原样本的因子解不适当'],
  [17, '有效重抽样不足 90%'],
] as const)(
  'omits misleading intervals for %i cases but reports excluded draws',
  async (n, reason) => {
    const { report } = await efaReport(
      rows.slice(0, n),
      efaSchema.parse({ variables, factors: 2, iterations: 10, bootstrap: 20 }),
      signal,
    )
    expect(report).toContain(reason)
    expect(report).toContain('排除的重抽样')
    expect(report).not.toMatch(/百分位置信区间|undefined|NaN/)
    if (n === 17)
      expect(
        reportTables(report).find((t) => t.header.includes('主因子一致率'))?.header,
      ).toHaveLength(2)
  },
)
