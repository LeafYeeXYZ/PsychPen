import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/hooks/useNav'
import { descriptionAnalysis, pearsonAnalysis } from '../src/lib/calculates/analysisReports'
import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { blockReport, moderation } from '../src/lib/calculates/regressionReports'
import { activeWorkers } from '../src/lib/calculates/task'
import { oneLinearAnalysis } from '../src/lib/calculates/testReports'
import {
  bookItems,
  bookMarkdown,
  checks,
  initialSettings,
  moveItem,
  sections,
  sheetText,
} from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { generateBook } from '../src/lib/publication/export'
import {
  bounds,
  display,
  estimate,
  probability,
  tableMarkdown,
  value,
  type ResultTable,
} from '../src/lib/publication/table'
import { createWord, splitGrid } from '../src/lib/publication/word'
import { entryOf } from '../src/lib/records/archive'
import { newStudy } from '../src/lib/records/recipe'
import { dataset } from './fixtures/datasets'

const { data: rows, cols } = await dataset('NeuroCog')
const study = await newStudy(rows, cols)
const variable = ['Attention', 'Visual', 'Memory']
const correlation = pearsonAnalysis(rows, { variable, alpha: 0.05, correction: 'holm' })
const entry = entryOf(
  { ...correlation, method: labels.PEARSON_CORRELATION_TEST, values: { variable, alpha: 0.05 } },
  variable,
  study,
  rows,
  'manual',
)
const style = { ...initialSettings, digits: 5 }
const items = bookItems([entry])
const content = sections(items, style, study)

afterEach(() => {
  vi.unstubAllGlobals()
})

it('同一批样本的有效数、均值、标准差、Pearson 方向及 Fisher 区间与独立 R 结果相符', () => {
  const t = descriptionAnalysis([...rows, { Attention: undefined, Memory: 70 }], {
    type: 'peer',
    variables: ['Attention', 'Memory'],
    statistic: ['count', 'mean', 'std'],
  }).tables[0]
  expect(t.counts).toEqual([242, 243])
  expect(t.rows[0]).toMatchObject([
    'Attention',
    242,
    { value: expect.closeTo(39.75206611570248, 11) },
    { value: expect.closeTo(13.49613806247623, 10) },
  ])
  const [pairs, matrix] = correlation.tables
  expect(pairs).toMatchObject({ n: 242, confidence: 95, correction: 'Holm' })
  expect(pairs.rows[1].slice(0, 3)).toMatchObject([
    'Attention',
    'Memory',
    { value: expect.closeTo(0.64858442276865, 11) },
  ])
  expect(pairs.rows[1][4]).toMatchObject({
    lower: expect.closeTo(0.5690196257488035, 6),
    upper: expect.closeTo(0.7161181090494663, 6),
  })
  expect(matrix.headers).toEqual(['', ...variable])
  expect(matrix.rows[0][3]).toEqual(matrix.rows[2][1])
  expect(content[0].notes.join('')).toContain('N = 242')
  expect(content[0].notes.join('')).toContain('Holm')
})

it('t 临界值与 R 的普通区间、HC3 区间和 Johnson–Neyman 两根相符', () => {
  const { tables } = blockReport(rows, {
    y: 'Verbal',
    blocks: [['Speed'], ['Attention', 'Visual']],
  })
  expect(tables[2].rows[0][3]).toMatchObject({ lower: expect.closeTo(10.0751695254112, 10) })
  expect(tables[3].rows[0][3]).toMatchObject({ lower: expect.closeTo(10.55953470673255, 10) })
  const { region } = moderation(rows, { x: 'Attention', w: 'Age', y: 'Memory', kind: 'continuous' })
  expect(region?.borders[0]).toBeCloseTo(-5.929007349217989, 8)
  expect(region?.borders[1]).toBeCloseTo(210.28563953113303, 10)
})

it('回归系数与增量 F 保留完整精度，Bootstrap 保留方向、有效次数和区间上下限', () => {
  const model = oneLinearAnalysis(rows, { x: 'Verbal', y: 'Speed' }).tables[0]
  expect(model.rows[0][1]).toMatchObject({ value: expect.closeTo(0.7264717469904922, 11) })
  const blocks = blockReport(rows, { y: 'Memory', blocks: [['Speed'], ['Attention', 'Visual']] })
    .tables[0]
  expect(blocks.rows[1][9]).toMatchObject({ value: expect.closeTo(32.03891519985312, 5) })
  const mediation = buildMediationReport({
    x: 'Age',
    m: 'Attention',
    y: 'Memory',
    xData: rows.map((r) => Number(r.Age)),
    mData: rows.map((r) => Number(r.Attention)),
    yData: rows.map((r) => Number(r.Memory)),
    N: rows.length,
    B: 1000,
    seed: 2026,
  })
  const effects = mediation.tables[0]
  expect(effects.rows[4][1]).toMatchObject({ value: expect.closeTo(-0.0281610733794869, 10) })
  expect(effects.rows[4][4]).toMatchObject({ kind: 'interval' })
  expect(effects.notes?.join('')).toContain('1000')
  const sheet = sheetText(effects, style, true).split('\n')
  expect(sheet[0]).toContain('下限\t95%置信区间 上限')
  expect(sheet[5].split('\t').slice(-2).map(Number).every(Number.isFinite)).toBe(true)
})

it('粘贴电子表格可拆分区间和系数，文本不触发公式，合法负数保持数值', () => {
  const t: ResultTable = {
    id: 'cells',
    title: '表',
    headers: ['=变量', '系数', '区间', '模型'],
    sample: '完整记录',
    rows: [
      [
        ' \t@x\n一',
        estimate(-1 / 3),
        bounds(-0.4333333333333, 0.123456),
        { kind: 'coefficients', values: [0.25, 0.35] },
      ],
      ['+SUM(A1)', value(0.001), '—', '—'],
    ],
  }
  const lines = sheetText(t, style, true).split('\n')
  expect(lines[0]).toBe("'=变量\t系数\t区间 下限\t区间 上限\tb0\tb1")
  expect(lines[1]).toBe("'  @x 一\t-0.3333333333333333\t-0.4333333333333\t0.123456\t0.25\t0.35")
  expect(lines[2]).toMatch(/^'\+SUM/)
  expect(lines.every((s) => s.split('\t').length === 6)).toBe(true)
  expect(sheetText(t, style)).toContain('-.33333')
  expect(display(probability(0.049999), initialSettings)).toBe('.050*')
  expect(display(probability(0.001), initialSettings)).toBe('.001**')
  expect(display(probability(0.0000001), { digits: 2, stars: false })).toBe('<.001')
  expect(display(estimate(-1e-11), initialSettings)).toBe('-1.000e-11')
})

it('编排只调整副本，按勾选顺序编号，逐表说明与历史版本检查一起保留', () => {
  const old = structuredClone(entry)
  old.id = 'old'
  old.revision = 0
  old.app = '3.7.0'
  old.recipe.filter = ':::Memory::: > 0'
  old.recipe.steps = [{ kind: 'settings', columns: [{ name: 'Memory', missingValues: [-99] }] }]
  old.inputRows = rows.length - 4
  const list = bookItems([entry, old])
  const warnings = checks(list, study).join(' ')
  for (const k of ['历史', '软件版本', '筛选条件', '缺失', '行数']) expect(warnings).toContain(k)
  list[1].included = false
  list[2].title = '调整后'
  list[2].note = '剔除异常记录'
  const order = moveItem(list, list[2].key, 0)
  const selected = sections(order, style, study)
  expect(selected[0].caption).toBe('表 1　调整后')
  expect(selected[0].notes.join('')).toContain('历史结果')
  expect(selected[0].notes.at(-1)).toBe('剔除异常记录')
  expect(selected[1].caption).toMatch(/^表 2/)
  expect(selected).toHaveLength(3)
  expect(entry.tables?.[0].title).not.toBe('调整后')
  expect(checks(list.slice(0, 2), study)).toEqual([])
  expect(moveItem(list, list[0].key, -1)).toBe(list)
})

it('编排区分样本矩的实质差异，混排时仅在工作表记录之间比较筛选和行数', () => {
  const sample = {
    variables: ['a', 'b'],
    covariance: [
      [1, 0.5],
      [0.5, 1],
    ],
    n: 200,
    means: [1, 2],
  }
  function matrix(changes = {}) {
    const values = { moments: JSON.stringify({ ...sample, ...changes }) }
    return entryOf(
      { method: labels.ADVANCED_SEM, values, report: 'SEM' },
      [],
      study,
      rows,
      'manual',
    )
  }
  const first = matrix()
  for (const change of [
    { variables: ['b', 'a'] },
    {
      covariance: [
        [1, 0.6],
        [0.6, 1],
      ],
    },
    { n: 201 },
    { divisor: 'n' },
    { means: [2, 1] },
  ]) {
    const warnings = checks(bookItems([first, matrix(change)]), study)
    expect(warnings).toContain('数据来源不同')
    expect(warnings.join('')).not.toMatch(/筛选|行数/)
  }
  const filtered = structuredClone(entry)
  filtered.id = 'filtered'
  filtered.recipe.filter = ':::Memory::: > 0'
  filtered.inputRows -= 4
  const mixed = checks(bookItems([first, filtered]), study)
  expect(mixed).toContain('数据来源不同')
  expect(mixed.join('')).not.toMatch(/筛选|行数|数据处理/)
  const warnings = checks(bookItems([first, filtered, entry]), study).join(' ')
  expect(warnings).toContain('筛选条件')
  expect(warnings).toContain('行数')
})

it('屏幕、Markdown、制表符与原生 Word 同源，Word 支持中文编辑、跨页表头、文末说明和内嵌图', async () => {
  const settings = { ...style, title: '社会支持 & <投入>', note: '样本说明', stars: false }
  const parts = sections(items, settings, study)
  const md = bookMarkdown(parts, settings, new Map())
  expect(md).toContain(tableMarkdown(correlation.tables[0], settings))
  expect(md).not.toContain('***')
  const exported = await generateBook(parts, settings, 'md', new AbortController().signal, vi.fn())
  expect(await exported.text()).toBe(md)
  const png = new Uint8Array([137, 80, 78, 71])
  const bundle = unzipSync(
    createWord({
      ...settings,
      style: settings,
      sections: [
        ...parts.map((s) => sectionData(s)),
        { kind: 'chart', caption: '图 1　趋势', png, notes: [] },
      ],
    }),
  )
  expect(strFromU8(bundle['[Content_Types].xml'])).toContain(
    'xmlns="http://schemas.openxmlformats.org/package/2006/content-types"',
  )
  const xml = strFromU8(bundle['word/document.xml'])
  expect(xml).toContain('社会支持 &amp; &lt;投入&gt;')
  expect(xml).toContain('<w:tblHeader/>')
  expect(xml).toContain('<w:tbl>')
  expect(xml).toContain('样本说明')
  expect(xml).toContain('w:orient="landscape"')
  expect(xml).toContain('r:embed="image1"')
  expect(Array.from(bundle['word/media/plot1.png'])).toEqual([...png])
  expect(strFromU8(bundle['word/_rels/document.xml.rels'])).not.toContain('External')
  for (const table of correlation.tables) {
    const sheet = sheetText(table, settings)
    for (const row of table.rows)
      for (const cell of row) {
        const shown = display(cell, settings)
        expect(xml).toContain(shown.replaceAll('<', '&lt;'))
        expect(sheet).toContain(shown)
        expect(md.replace(/<\/?i>/g, '')).toContain(shown)
      }
  }
})
it('宽表自动分栏时保留两列变量名，不漏列也不重复数值列', () => {
  const headers = Array.from({ length: 27 }, (_, i) => '学习动机维度' + i)
  const parts = splitGrid({ kind: 'grid', repeat: 2, headers, rows: [headers] }, 9360)
  expect(parts.length).toBeGreaterThan(1)
  for (const part of parts) {
    expect(part.slice(0, 2).map((c) => c.i)).toEqual([0, 1])
    expect(part.reduce((n, c) => n + c.size, 0)).toBe(9360)
  }
  expect(parts.flatMap((p) => p.slice(2).map((c) => c.i))).toEqual(
    headers.slice(2).map((_, i) => i + 2),
  )
})
it('旧报告只转写显示文本，不推断未取整数值', () => {
  const old = {
    ...entry,
    tables: undefined,
    report: '## 旧值\n\n| 变量 | p |\n|---|---|\n| 甲 | <i><.001***</i> |',
  }
  const original = bookItems([old])
  expect(checks(original, study).join('')).toContain('沿用原显示精度')
  const previous = sections(original, style, study)
  expect(wordBlocks({ ...style, style, sections: [sectionData(previous[0])] })).toContainEqual({
    kind: 'grid',
    headers: ['变量', 'p'],
    rows: [['甲', '<.001***']],
    repeat: 1,
  })
})
it('Word 导出中断和传输失败都会清理 Worker', async () => {
  const terminate = vi.fn()
  class FakeWorker extends EventTarget {
    terminate = terminate
    postMessage() {}
  }
  vi.stubGlobal('Worker', FakeWorker)
  const controller = new AbortController()
  const pending = generateBook(content, style, 'docx', controller.signal, vi.fn())
  expect(activeWorkers()).toBe(1)
  controller.abort()
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  expect(activeWorkers()).toBe(0)
  vi.stubGlobal(
    'Worker',
    class extends FakeWorker {
      override postMessage() {
        throw new Error('传输失败')
      }
    },
  )
  await expect(
    generateBook(content, style, 'docx', new AbortController().signal, vi.fn()),
  ).rejects.toThrow('传输失败')
  expect(activeWorkers()).toBe(0)
  expect(terminate).toHaveBeenCalledTimes(2)
})
