import { afterEach, expect, it } from 'vite-plus/test'

import { searchMethods } from '../src/components/views/methodCatalog'
import {
  STATISTICS_SUB_PAGES_LABELS as labels,
  STATISTICS_SUB_PAGES_MAP as stats,
} from '../src/hooks/useNav'
import { pearsonAnalysis } from '../src/lib/calculates/runCorrelation'
import { setLanguage } from '../src/lib/locale'
import { bookMarkdown, sections, sheetText } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { linkedPlot } from '../src/lib/publication/linked'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { analysisTools } from '../src/tools/funcs/statistics'
import type { DataRow, Variable } from '../src/types'
import { permutationCases } from './fixtures/methods'

const cols: Variable[] = ['x', 'y', 'z'].map((name) => ({ name, type: '等距或等比数据' }))
cols.push({ name: 'g', type: '称名或等级数据' })
const rows: DataRow[] = [
  { x: 1, y: 0, z: 3, g: 'A' },
  { y: 999 },
  { x: 2, y: 1, z: 2, g: 'A' },
  { x: 3, y: 2, z: 1, g: 'B' },
  { x: 4, y: 3, g: 'B' },
  { x: 999 },
]
const signal = new AbortController().signal

type Id = keyof typeof permutationCases
async function run(id: Id, extra: object = {}) {
  const method = labels[id]
  const tool = analysisTools.find((t) => t.method === method)
  if (!tool) throw new Error(id)
  const input = { ...permutationCases[id], ...extra }
  const resolved = tool.resolve(input, cols)
  expect(validateForm(method, resolved.values, cols)).toEqual(resolved)
  const result = await tool.execute(input, { rows, cols, signal })
  const entry = entryOf(result, resolved.columns, newStudy(rows, cols), rows)
  const replay = parameters(method, entry.values)
  expect((await replay.tool.execute(replay.raw, { rows, cols, signal })).report).toBe(result.report)
  return entry
}

afterEach(() => setLanguage('zh'))

it.each(['TWO_SAMPLE_T_TEST', 'PEER_SAMPLE_T_TEST', 'PEARSON_CORRELATION_TEST'] as const)(
  '%s 从原入口检索、复算并按两种语言导出置换检验',
  async (id) => {
    const outputs = []
    for (const lang of ['zh', 'en'] as const) {
      setLanguage(lang)
      expect(searchMethods(stats, lang === 'zh' ? '置换检验' : 'permutation')).toContain(labels[id])
      const entry = await run(id)
      expect(entry.method).toBe(id)
      const table = entry.tables?.[0]
      if (!table) throw new Error(id)
      expect(table.rows.every((row) => row.length === table.headers.length)).toBe(true)
      const items = sections([entry]).filter((s) => s.kind === 'markdown')
      const markdown = bookMarkdown(items, new Map())
      const blocks = wordBlocks(items.map((s) => sectionData(s)))
      expect(markdown).toContain(lang === 'zh' ? '置换检验' : 'permutation test')
      expect(blocks.some((b) => b.kind === 'grid')).toBe(true)
      const printed = JSON.stringify([entry.report, table, blocks, markdown])
      expect(printed).not.toMatch(/NaN|undefined|Worker|WebAssembly/)
      if (lang === 'en') expect(printed).not.toMatch(/\p{Script=Han}/u)
      outputs.push(table.rows.map((row) => row.filter((v) => typeof v !== 'string')))
    }
    expect(outputs[0]).toEqual(outputs[1])
  },
)

it('组序、非零检验值、单尾方向和精确枚举按原设置生效', async () => {
  const entry = await run('TWO_SAMPLE_T_TEST')
  expect(entry.tables?.[0].rows[0]).toMatchObject([
    'A',
    'B',
    2,
    2,
    { value: -2 },
    { value: 1 / 3 },
    '精确',
    6,
  ])
  if (!entry.tables) throw new Error(entry.method)
  expect(sheetText(entry.tables[0], true)).toContain(String(1 / 3))
  const shifted = await run('TWO_SAMPLE_T_TEST', { expect: -2 })
  expect(shifted.tables?.[0].rows[0][5]).toMatchObject({ value: 1 })
  const left = await run('TWO_SAMPLE_T_TEST', { alternative: 'less' })
  expect(left.tables?.[0].rows[0][5]).toMatchObject({ value: 1 / 6 })
})

it('配对仅保留完整记录，常数差仍可置换', async () => {
  const entry = await run('PEER_SAMPLE_T_TEST')
  expect(entry.tables?.[0].rows[0]).toMatchObject([
    'x',
    'y',
    4,
    { value: 1 },
    { value: 1 / 8 },
    '精确',
    16,
  ])
  expect(entry.report).not.toContain('随机种子')
  const random = await run('PEER_SAMPLE_T_TEST', { permutation: 'random', permutations: 499 })
  expect(random.report).toContain('随机种子为 0')
  expect(random.report).toContain('另计原排列')
  expect(random.tables?.[0].rows[0].slice(-2)).toEqual(['随机', 499])
})

it('Pearson 成对删除、整行删除和校正使用对应的置换 p 值', async () => {
  const entry = await run('PEARSON_CORRELATION_TEST')
  expect(entry.report).toContain('随机种子为 73')
  expect(linkedPlot(entry)).toBeUndefined()
  expect(entry.tables?.[0].rows.map((row) => row[2])).toEqual([4, 3, 3])
  const values = {
    variable: ['x', 'y', 'z'],
    permutation: 'exact' as const,
    alpha: 0.05,
    correction: 'holm' as const,
  }
  const pairs = pearsonAnalysis(rows, { ...values, missing: 'pairwise' }).tables[0]
  expect(pairs.rows[0].slice(4)).toMatchObject([{ value: 1 / 12 }, { value: 1 / 4 }, '精确', 24])
  expect(pairs.rows[1].slice(4)).toMatchObject([{ value: 1 / 3 }, { value: 2 / 3 }, '精确', 6])
  const listwise = pearsonAnalysis(rows, { ...values, alternative: 'less' }).tables[0]
  expect(listwise.rows.map((row) => row[2])).toEqual([3, 3, 3])
  expect(listwise.rows[1][4]).toMatchObject({ value: 1 / 6 })
  const sparse = pearsonAnalysis(
    rows.map((r) => ({ ...r, z: 1 })),
    { ...values, missing: 'pairwise' },
  ).tables[0]
  expect(sparse.rows[0][5]).toMatchObject({ value: 1 / 12 })
  expect(sparse.rows[1][5]).toBe('—')
})

it('拒绝错误的置换参数和错用的单尾相关，精确超限不改为随机', async () => {
  await expect(run('PEER_SAMPLE_T_TEST', { variable2: 'x' })).rejects.toThrow()
  await expect(run('PEER_SAMPLE_T_TEST', { seed: -1 })).rejects.toThrow()
  await expect(run('PEER_SAMPLE_T_TEST', { permutations: 1.5 })).rejects.toThrow()
  await expect(run('TWO_SAMPLE_T_TEST', { seed: 0 })).rejects.toThrow()
  expect(() =>
    validateForm(
      labels.PEARSON_CORRELATION_TEST,
      { variable: ['x', 'y'], alpha: 0.05, alternative: 'less' },
      cols,
    ),
  ).toThrow('单尾')
  const large = Array.from({ length: 10 }, (_, i) => ({ x: i, y: i * i }))
  expect(() =>
    pearsonAnalysis(large, {
      variable: ['x', 'y'],
      alpha: 0.05,
      permutation: 'exact',
      missing: 'pairwise',
    }),
  ).toThrow('随机置换')
  expect(() =>
    pearsonAnalysis(
      large,
      { variable: ['x', 'y'], alpha: 0.05, permutation: 'auto' },
      AbortSignal.abort(),
    ),
  ).toThrow()
})
