import { afterEach, expect, it } from 'vite-plus/test'

import { runDemographics } from '../src/lib/calculates/runDemographics'
import { setLanguage } from '../src/lib/locale'
import { sections, sheetText } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { splitGrid } from '../src/lib/publication/word'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { demographicsTool as tool } from '../src/tools/funcs/statistics/demographics'
import type { DataRow, Variable } from '../src/types'

const cols: Variable[] = [
  { name: 'g' },
  { name: 'h' },
  { name: 'x', type: '等距或等比数据' },
  { name: 'y', type: '等距或等比数据' },
]
const rows: DataRow[] = Array.from({ length: 12 }, (_, i) => ({
  g: i < 6 ? 'A|B' : 'C',
  h: [2, 10, 11][Math.floor(i / 4)],
  x: i + 1,
  y: i < 8 ? (i + 1) ** 2 : undefined,
}))
const signal = new AbortController().signal
const settings = { groups: ['g', 'h'], outcomes: ['x', 'y'], postHoc: true }
afterEach(() => setLanguage('zh'))

it('按组合删除缺失并选择检验，助手设置复算后保留未舍入结果和宽表标识列', async () => {
  const output = await tool.execute(settings, { rows, cols, signal })
  const { columns, values } = validateForm(tool.method, output.values, cols)
  expect(columns).toEqual(['x', 'y', 'g', 'h'])
  expect(values).toEqual({ ...settings, method: 'welch', correction: 'holm' })
  const entry = entryOf(output, columns, newStudy(rows, cols), rows)
  const replay = await tool.execute(entry.values, { rows, cols, signal })
  expect(replay.report).toBe(output.report)
  expect(entry.method).toBe('DEMOGRAPHICS')
  const [tests, groups, pairs] = entry.tables ?? []
  expect(tests.rows.map((row) => row.slice(0, 3))).toEqual([
    ['g', 'x', 'Welch t'],
    ['g', 'y', 'Welch t'],
    ['h', 'x', 'Welch F'],
    ['h', 'y', 'Welch t'],
  ])
  expect(groups.rows.map((row) => row.slice(2, 4))).toEqual([
    ['A|B', 6],
    ['C', 6],
    ['A|B', 6],
    ['C', 2],
    ['2', 4],
    ['10', 4],
    ['11', 4],
    ['2', 4],
    ['10', 4],
  ])
  const first = sheetText(tests, true).split('\n')[1].split('\t').map(Number)
  expect(first[3]).toBeCloseTo(-6 / Math.sqrt(7 / 6), 13)
  expect(first[4]).toBeCloseTo(10, 13)
  expect(first[8]).toBeCloseTo(-6 / Math.sqrt(3.5), 13)
  expect(pairs.rows.map((row) => row.slice(0, 4))).toEqual([
    ['h', 'x', '2', '10'],
    ['h', 'x', '2', '11'],
    ['h', 'x', '10', '11'],
  ])
  const grids = wordBlocks([sectionData(sections([entry])[0])]).filter((b) => b.kind === 'grid')
  expect(grids.map((grid) => grid.repeat)).toEqual([2, 3, 4])
  expect(grids[1].rows[0].slice(2, 5)).toEqual(['A|B', '6', '3.500'])
  for (const part of splitGrid(grids[2], 7200))
    expect(part.slice(0, 4).map((c) => c.i)).toEqual([0, 1, 2, 3])
})

it('非参数检验区分精确 U 和 H，关闭校正后省略校正列', async () => {
  setLanguage('en')
  const output = await runDemographics(
    rows,
    { ...settings, method: 'rank', correction: 'none' },
    signal,
  )
  expect(output.report).not.toMatch(/\p{Script=Han}|NaN|undefined|Adj\. p/u)
  expect(output.report).toContain('rank-biserial')
  expect(output.report).toContain('rank ε²')
  expect(output.tables?.[0].rows.map((r) => r[2])).toEqual([
    'U (exact)',
    'U (exact)',
    'H',
    'U (exact)',
  ])
  expect(output.tables?.[2].rows.map((r) => r[4])).toEqual(Array(3).fill('U (exact)'))
})

it('保留无法检验的组合及组内描述，按计划比较数校正', async () => {
  const subset = rows.map((row, i) => ({ ...row, y: i < 3 ? row.y : undefined }))
  const output = await runDemographics(
    subset,
    { ...settings, method: 'standard', correction: 'bonferroni' },
    signal,
  )
  const [tests, groups, pairs] = output.tables ?? []
  expect(tests.rows.map((r) => r[2])).toEqual(['t', '—', 'F', '—'])
  expect(tests.rows[1].at(-1)).toContain('不足')
  expect(groups.rows.map((r) => r[3])).toEqual([6, 6, 3, 4, 4, 4, 3])
  const raw = sheetText(tests, true).split('\n')[1].split('\t').map(Number)
  expect(raw[7]).toBeCloseTo(4 * raw[6], 14)
  const pair = sheetText(pairs, true).split('\n')[1].split('\t').map(Number)
  expect(pair[8]).toBeCloseTo(3 * pair[7], 14)
  expect(output.report).not.toMatch(/NaN|undefined/)
})

it('拒绝空选择、重复或非数值因变量，并响应取消', async () => {
  expect(() => tool.resolve({ ...settings, groups: [] }, cols)).toThrow()
  expect(() => tool.resolve({ ...settings, outcomes: ['g'] }, cols)).toThrow()
  expect(() => tool.resolve({ ...settings, outcomes: ['x', 'x'] }, cols)).toThrow()
  await expect(runDemographics(rows, { ...settings, groups: ['x'] }, signal)).rejects.toThrow()
  await expect(
    runDemographics([{ g: 0, x: 'abc' }], { groups: ['g'], outcomes: ['x'] }, signal),
  ).rejects.toThrow()
  await expect(runDemographics(rows, settings, AbortSignal.abort())).rejects.toMatchObject({
    name: 'AbortError',
  })
})
