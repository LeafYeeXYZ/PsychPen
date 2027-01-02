import { openZip } from 'psychpen/zip'
import { expect, it } from 'vite-plus/test'

import { correlationTableReport } from '../src/lib/calculates/runCorrelation'
import { setLanguage } from '../src/lib/locale'
import { sections, sheetText } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { createWord } from '../src/lib/publication/word'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { correlationTableTool } from '../src/tools/funcs/statistics/correlationTable'

const variables = ['X|<a>', 'Y', 'Z']
const rows = [1, 2, 3, 4, 5, 6, undefined, 8].map((x, i) => ({
  [variables[0]]: x,
  Y: [2, 1, 3, 4, 6, 5, 7, undefined][i],
  Z: [8, 1, 5, 3, undefined, undefined, 3, 4][i],
  a: [1, 2, 3, 4, 3, 6, 1, 3][i],
  b: [2, 1, undefined, 4, 3, 5, 6, 5][i],
}))
const cols = [...variables, 'a', 'b'].map((name) => ({ name, type: '等距或等比数据' as const }))
const settings = {
  variables,
  diagonal: 'reliability',
  method: 'spearman',
  missing: 'pairwise',
  reliability: [
    { variable: 'Y', coefficient: 0.8 },
    { variable: variables[0], items: ['a', 'b'] },
  ],
} as const

it.each(['zh', 'en'] as const)(
  'exports one three-line table and replays its keyed items in %s',
  async (language) => {
    setLanguage(language)
    try {
      const context = { rows, cols, signal: new AbortController().signal }
      const output = await correlationTableTool.execute(settings, context)
      const { columns, values } = validateForm(output.method, output.values, cols)
      expect(columns).toEqual(cols.map((c) => c.name))
      const entry = entryOf(output, columns, newStudy(rows, cols), rows)
      expect(entry.method).toBe('CORRELATION_TABLE')
      expect(entry.values).toEqual(values)
      expect((await correlationTableTool.execute(entry.values, context)).report).toBe(entry.report)
      expect(entry.tables).toHaveLength(1)
      const table = entry.tables?.[0]
      if (!table) throw new Error('Expected a structured table')
      expect(table.headers.slice(1)).toEqual(['n', 'M', 'SD', '1', '2', '3'])
      expect(table.rows[0].slice(1)).toMatchObject([
        7,
        { value: 29 / 7 },
        { value: expect.closeTo(Math.sqrt(122 / 21), 12) },
        { value: expect.closeTo(256 / 297, 12) },
        6,
        5,
      ])
      expect(table.rows[1].slice(4)).toMatchObject([
        { value: 31 / 35, p: 1 / 30 },
        { value: 0.8 },
        5,
      ])
      expect(table.rows[2][6]).toBe('')
      expect(sheetText(table, true).split('\n')[2].split('\t')[4]).toBe(String(31 / 35))
      expect(sheetText(table)).toContain('.886*')
      const input = sections([entry]).map((s) => sectionData(s))
      const grids = wordBlocks(input).filter((b) => b.kind === 'grid')
      expect(grids).toHaveLength(1)
      expect(grids[0].rows[0]).toEqual(['1. X|<a>', '7', '4.143', '2.410', '.862', '6', '5'])
      const bundle = openZip((await createWord(input)).buffer)
      const xml = new TextDecoder().decode(await bundle.read('word/document.xml'))
      expect(xml.match(/<w:tbl>/g)).toHaveLength(1)
      expect(xml).toContain('<w:tblBorders><w:top w:val="single"')
      expect(xml).toContain('<w:bottom w:val="single"')
      expect(xml).toContain('<w:tcBorders><w:bottom w:val="single"')
      expect(xml).toContain('X|&lt;a&gt;')
      expect(xml).toContain('.886*')
      expect(xml).toContain('*** p &lt; .001')
      expect(xml).toContain('n = 6')
    } finally {
      setLanguage('zh')
    }
  },
)

it('preserves variable order and hides both stars and their legend on request', async () => {
  const { tables, report } = await correlationTableReport(rows, {
    variables: ['Y', variables[0]],
    stars: false,
    diagonal: 'blank',
  })
  expect(report).not.toContain('*')
  expect(tables[0].rows[0]).toEqual(['1. Y', expect.anything(), expect.anything(), '', ''])
  expect(tables[0].rows[1][3]).toMatchObject({ value: 31 / 35 })
  expect(report).toContain('N = 6')
})

it('validates item assignments and rejects ambiguous, unrelated or missing input', () => {
  const first = settings.reliability[0]
  for (const reliability of [
    [],
    [first, first],
    [{ variable: 'Y', items: ['a'] }],
    [{ ...first, items: ['a', 'b'] }],
    [{ variable: 'Z', items: ['Z', 'a'] }],
    [{ variable: 'Z', items: ['a', 'a'] }],
    [{ variable: 'Y', items: ['a', 'q'] }],
    [{ variable: 'a', coefficient: 0.9 }],
  ])
    expect(() => correlationTableTool.resolve({ ...settings, reliability }, cols)).toThrow()
  expect(() => correlationTableTool.resolve({ ...settings, diagonal: 'one' }, cols)).toThrow()
  expect(() => correlationTableTool.resolve({ variables: ['Y', 'Y'] }, cols)).toThrow()
})
