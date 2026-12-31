import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/hooks/useNav'
import { descriptionAnalysis, pearsonAnalysis } from '../src/lib/calculates/analysisReports'
import { buildMediationReport } from '../src/lib/calculates/mediationReport'
import { blockReport, moderation } from '../src/lib/calculates/regressionReports'
import { activeWorkers } from '../src/lib/calculates/task'
import { oneLinearAnalysis } from '../src/lib/calculates/testReports'
import { setLanguage } from '../src/lib/locale'
import { bookMarkdown, sections, sheetText } from '../src/lib/publication/book'
import { reportFigure } from '../src/lib/publication/chart'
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
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { dataset } from './fixtures/datasets'

const { data: rows, cols } = await dataset('NeuroCog')
const study = newStudy(rows, cols)
const variable = ['Attention', 'Visual', 'Memory']
const correlation = pearsonAnalysis(rows, { variable, alpha: 0.05, correction: 'holm' })
const entry = entryOf(
  { ...correlation, method: labels.PEARSON_CORRELATION_TEST, values: { variable, alpha: 0.05 } },
  variable,
  study,
  rows,
)
const digits = 5
const content = sections([entry], digits)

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
  const sheet = sheetText(effects, digits, true).split('\n')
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
  const lines = sheetText(t, digits, true).split('\n')
  expect(lines[0]).toBe("'=变量\t系数\t区间 下限\t区间 上限\tb0\tb1")
  expect(lines[1]).toBe("'  @x 一\t-0.3333333333333333\t-0.4333333333333\t0.123456\t0.25\t0.35")
  expect(lines[2]).toMatch(/^'\+SUM/)
  expect(lines.every((s) => s.split('\t').length === 6)).toBe(true)
  expect(sheetText(t, digits)).toContain('-.33333')
  expect(display(probability(0.049999), 3)).toBe('.050*')
  expect(display(probability(0.001), 3)).toBe('.001**')
  expect(display(probability(0.0000001), 2)).toBe('<.001***')
  expect(display(estimate(-1e-11), 3)).toBe('-1.000e-11')
})

it('按加入顺序混排，附属图和系数图始终跟随完整的统计结果', () => {
  const trend = { title: '趋势', x: 'x', y: 'y', series: [{ name: 'x', data: [1, 2] }] }
  const plot = {
    id: 'standalone',
    study: study.id,
    columns: variable,
    title: '趋势 & <均值>',
    figure: reportFigure(trend),
  }
  const regression = {
    ...entry,
    ...oneLinearAnalysis(rows, { x: 'Verbal', y: 'Speed' }),
    method: 'ONE_LINEAR_REGRESSION' as const,
    id: 'regression',
    chart: trend,
  }
  const parts = sections([entry, plot, regression], digits)
  expect(parts.map((s) => s.sourceId)).toEqual([
    entry.id,
    plot.id,
    regression.id,
    regression.id,
    regression.id,
  ])
  expect(parts.map((s) => s.caption)).toEqual([
    'Pearson 相关检验',
    '图 1　趋势 & <均值>',
    '一元线性回归',
    '图 2　趋势',
    '图 3　回归系数图',
  ])
  expect(parts[1]).toMatchObject({ kind: 'plot', figure: plot.figure })
  expect(parts[2]).toMatchObject({ kind: 'markdown', markdown: expect.stringContaining('y =') })
  const png = new Uint8Array([137, 80, 78, 71])
  const bundle = unzipSync(createWord(parts.map((s) => sectionData(s, png))))
  const xml = strFromU8(bundle['word/document.xml'])
  expect(xml).toContain('趋势 &amp; &lt;均值&gt;')
  expect(xml).toContain('r:embed="image3"')
  expect(Array.from(bundle['word/media/plot1.png'])).toEqual([...png])
  expect(strFromU8(bundle['word/_rels/document.xml.rels'])).not.toContain('External')
  const md = bookMarkdown(
    parts,
    new Map(parts.map((s) => [s.key, 'data:image/png;base64,iVBORw=='])),
  )
  expect(md.match(/data:image\/png;base64,/g)).toHaveLength(3)
  for (const text of [xml, md]) {
    const order = ['Pearson 相关检验', '图 1', '一元线性回归', '图 2', '图 3'].map((name) =>
      text.indexOf(name),
    )
    expect(order[0]).toBeGreaterThan(-1)
    expect(order).toEqual(order.toSorted((a, b) => a - b))
  }
})

it('相同的已舍入表格各自从原始值取精度，正文保持不变', () => {
  const first = { ...correlation.tables[0], headers: ['数值'], rows: [[value(0.12341)]] }
  const second = { ...first, rows: [[value(0.12342)]] }
  const report = [
    '## 标题',
    '说明 .123',
    tableMarkdown(first),
    '下一张表',
    tableMarkdown(second),
  ].join('\n\n')
  const result = { ...entry, tables: [first, second], report }
  const [section] = sections([result], 5)
  expect(section).toMatchObject({
    caption: '标题',
    markdown: ['说明 .123', tableMarkdown(first, 5), '下一张表', tableMarkdown(second, 5)].join(
      '\n\n',
    ),
  })
  expect(result.report).toBe(report)
})

it('切换语言后仍可调整含系数列表的表格精度', () => {
  const model: ResultTable = {
    id: 'comparison',
    title: '模型',
    headers: ['参数'],
    sample: '',
    rows: [[{ kind: 'coefficients', values: [1 / 3] }]],
  }
  const result = { ...entry, tables: [model], report: tableMarkdown(model) }
  try {
    setLanguage('en')
    expect(sections([result], 6)[0]).toMatchObject({ markdown: expect.stringContaining('.333333') })
  } finally {
    setLanguage('zh')
  }
})

it('预览、Markdown、制表符与 Word 共用原始精度、解释、显著性和可编辑表格', async () => {
  const md = bookMarkdown(content, new Map())
  expect(md).toContain(tableMarkdown(correlation.tables[0], digits))
  expect(md.match(/Pearson 相关检验/g)).toHaveLength(1)
  expect(md).toContain('α = 0.05')
  expect(md).toContain('***')
  const exported = await generateBook(content, 'md', new AbortController().signal, vi.fn())
  expect(await exported.text()).toBe(md)
  const input = content.map((s) => sectionData(s))
  expect(
    wordBlocks(input)
      .filter((b) => b.kind === 'grid')
      .map((b) => b.repeat),
  ).toEqual([2, 1])
  const bundle = unzipSync(createWord(input))
  expect(strFromU8(bundle['[Content_Types].xml'])).toContain(
    'xmlns="http://schemas.openxmlformats.org/package/2006/content-types"',
  )
  const xml = strFromU8(bundle['word/document.xml'])
  expect(xml).toContain('统计报告')
  expect(xml).toContain('<w:tblHeader/>')
  expect(xml).toContain('<w:tbl>')
  expect(xml).toContain('α = 0.05')
  expect(xml).toContain('Holm')
  expect(xml).toContain('w:orient="landscape"')
  for (const table of correlation.tables) {
    const sheet = sheetText(table, digits)
    for (const row of table.rows)
      for (const cell of row) {
        const shown = display(cell, digits)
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
it('未保存原始数值的结果只转写显示文本，不推断未取整数值', () => {
  const old = {
    ...entry,
    tables: undefined,
    report: '## 旧值\n\n| 变量 | p |\n|---|---|\n| 甲 | <i><.001***</i> |',
  }
  const previous = sections([old], digits)
  expect(wordBlocks([sectionData(previous[0])])).toContainEqual({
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
  const pending = generateBook(content, 'docx', controller.signal, vi.fn())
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
    generateBook(content, 'docx', new AbortController().signal, vi.fn()),
  ).rejects.toThrow('传输失败')
  expect(activeWorkers()).toBe(0)
  expect(terminate).toHaveBeenCalledTimes(2)
})
