import { readCsv } from 'psychpen/sheet'
import { afterEach, expect, it } from 'vite-plus/test'

import { buildMissingReport } from '../src/lib/calculates/missingDataReport'
import { calculate } from '../src/lib/calculates/pipeline'
import { runMissingData } from '../src/lib/calculates/runMissingData'
import { setLanguage } from '../src/lib/locale'
import { sheetText } from '../src/lib/publication/book'
import { reportFigure } from '../src/lib/publication/chart'
import { missingDataTool } from '../src/tools/funcs/statistics/missingData'
import { dataset } from './fixtures/datasets'

afterEach(() => setLanguage('zh'))

const signal = new AbortController().signal
const variables = ['x', 'y']
const options = { variables, mcar: true }

it('缺失分析保留完全缺失行，估计、模式编号和筛选前行号可分别核对', async () => {
  const data = [
    { x: 1, y: 3 },
    { x: 2, y: 5 },
    { x: 4, y: 1 },
    { x: 6, y: 7 },
    { x: -99, y: 20 },
    { x: 5 },
    { x: 8 },
    { y: 2 },
    { y: 4 },
    { x: -99 },
  ]
  const { unfiltered } = calculate([{ name: 'x', missingValues: [-99] }, { name: 'y' }], data)
  const rows = unfiltered.filter((_, i) => i !== 4)
  const output = await runMissingData(rows, options, signal, unfiltered)
  const [test, columns, patterns, cases] = output.tables
  expect(output.report).toContain('完整记录 4 条，含缺失值的记录 5 条')
  expect(output.report).toContain('检验排除 1 条')
  expect(test.n).toBe(8)
  expect(test.rows[0][2]).toBe(2)
  expect(Number(sheetText(test, true).split('\n')[1].split('\t')[1])).toBeCloseTo(
    3.1434087155681136,
    10,
  )
  expect(columns.rows[0]).toEqual([1, 'x', 6, 3, { kind: 'stat', value: (3 / 9) * 100 }])
  expect(patterns.rows.map((row) => row[2])).toEqual([4, 2, 2, 1])
  expect(cases.rows.map((row) => row[0])).toEqual([6, 7, 8, 9, 10])
  expect(cases.rows.at(-1)?.slice(0, 3)).toEqual([10, 4, 2])
  const csv = await readCsv(await output.attachment.arrayBuffer())
  expect(csv.rows).toHaveLength(9)
  expect(csv.rows[0]).toMatchObject({ 筛选前行号: 1, 缺失数: 0 })
  expect(csv.rows.at(-1)).toMatchObject({
    筛选前行号: 10,
    模式: 4,
    缺失数: 2,
    '缺失率 (%)': 100,
    缺失变量: 'x、y',
  })
  const chart = output.chart
  expect(chart.series.map((s) => s.data)).toEqual([
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ])
  const figure = reportFigure(chart)
  expect(figure.table[1].slice(1, 5)).toEqual(['有效', '有效', '缺失', '缺失'])
  setLanguage('en')
  expect(reportFigure(chart)).toEqual(figure)
})

it('允许分类变量，跳过不可用的检验；列名中的 Markdown 和 CSV 特殊字符保持为文本', async () => {
  setLanguage('en')
  const names = ['=x|1', 'group']
  const cols = names.map((name) => ({ name }))
  const rows = [{ group: 'A' }, { '=x|1': 3, group: 'B' }, { '=x|1': 5 }, { '=x|1': 6, group: 'A' }]
  const result = await missingDataTool.execute({ variables: names }, { rows, signal, cols })
  expect(result.values.mcar).toBe(true)
  expect(result.report).toContain('numeric variables')
  expect(result.report).toContain('=x\\|1')
  expect(result.report).not.toMatch(/\p{Script=Han}/u)
  expect(await result.attachment?.text()).toContain("'=x|1")
  const summary = await missingDataTool.execute(
    { variables: names, mcar: false },
    { rows, signal, cols },
  )
  expect(summary.report).not.toContain('Little')
  expect(summary.tables).toEqual(result.tables)
  expect(() => missingDataTool.resolve({ variables: [] }, cols)).toThrow()
  expect(() => missingDataTool.resolve({ variables: ['group', 'group'] }, cols)).toThrow()
  expect(() => missingDataTool.resolve({ variables: ['other'] }, cols)).toThrow()
  expect(() => runMissingData(rows, options, AbortSignal.abort())).toThrow()
})

it('图和报告只概览常见模式，下载包含全部行并正确定位高缺失变量', async () => {
  const names = Array.from({ length: 26 }, (_, i) => 'very_long_variable_name_' + i)
  const matrix = Array.from({ length: 64 }, (_, i) =>
    names.map((_name, j) => (j === 25 || (j < 6 && i & (1 << j)) ? undefined : 1)),
  )
  const { report, tables, chart, attachment } = buildMissingReport({
    matrix,
    variables: names,
    mcar: false,
  })
  expect(report).toContain('共 64 种模式')
  expect(tables.map((t) => t.rows.length)).toEqual([26, 30, 20])
  expect(tables.at(-1)?.rows[0][0]).toBe(64)
  const figure = reportFigure(chart)
  expect(figure.table[1][0]).toContain(names[25])
  expect(figure.table).toHaveLength(25)
  expect(figure.table[1]).toHaveLength(14)
  expect(figure.description).toContain('最常见')
  expect((await readCsv(await attachment.arrayBuffer())).rows).toHaveLength(64)
})

it('公开样本生成可复核的 Little 检验结果', async () => {
  const { data } = await dataset('bfi')
  const output = await runMissingData(
    data,
    { variables: ['A1', 'A2', 'A3', 'A4', 'A5'], mcar: true },
    signal,
  )
  expect(output.tables[0].id).toBe('mcar')
  expect(output.report).not.toMatch(/NaN|Infinity|undefined/)
})
