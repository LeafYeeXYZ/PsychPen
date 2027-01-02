import { expect, it } from 'vite-plus/test'

import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/hooks/useNav'
import { setLanguage } from '../src/lib/locale'
import { drawPlot } from '../src/lib/plots/draw'
import { plotSchema } from '../src/lib/plots/schema'
import { sections, sheetText } from '../src/lib/publication/book'
import { linkedPlot } from '../src/lib/publication/linked'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import type { DataRow, Variable } from '../src/types'

const variables = ['x', 'y', 'z']
const cols: Variable[] = [...variables, 'w'].map((name) => ({ name, type: '等距或等比数据' }))
const signal = new AbortController().signal
const rows: DataRow[] = [
  ...[2, 1, 4, 3, 5, 6].map((y, i) => ({ x: i + 1, y, w: [1, 5, 3, 2, 4][i] })),
  ...[2, 4, 1, 5, 3].map((z, i) => ({ x: i + 1, z, w: [3, 5, 1, 2][i] })),
]

async function run(method: keyof typeof labels, form: object, data = rows) {
  const { tool, raw } = parameters(labels[method], form)
  const { columns } = validateForm(labels[method], form, cols)
  const result = await tool.execute(raw, { cols, rows: data, signal })
  return entryOf(result, columns, newStudy(data, cols), data)
}

// R cor.test followed by p.adjust(..., "holm") on the two estimable pairs.
it.each([
  ['PEARSON_CORRELATION_TEST', 0.88571428571428579, 0.03769096209912532],
  ['SPEARMAN', 0.88571428571428579, 0.06666666666666667],
  ['KENDALL', 0.73333333333333328, 0.11111111111111116],
] as const)('%s 在没有完整行时按对选样，热图、导出和校正结果一致', async (method, r, p) => {
  const selection =
    method === 'PEARSON_CORRELATION_TEST' ? { variable: variables, alpha: 0.05 } : { variables }
  const form = { ...selection, correction: 'holm' }
  await expect(run(method, form)).rejects.toThrow('完整记录')
  const entry = await run(method, { ...form, missing: 'pairwise' })
  const pairs = entry.tables?.find((t) => t.id === 'pairs')
  if (!pairs) throw new Error(method)
  expect(entry.values).toMatchObject({ missing: 'pairwise' })
  expect(pairs.n).toBeUndefined()
  expect(pairs.rows.map((row) => row.at(-1))).toEqual([6, 5, 0])
  expect(pairs.rows[0][2]).toMatchObject({ value: expect.closeTo(r, 13) })
  expect(pairs.rows[0].at(-2)).toMatchObject({ value: expect.closeTo(p, 13) })
  expect(pairs.rows[2][2]).toBe('—')
  expect(pairs.rows[2].at(-2)).toBe('—')
  expect(sheetText(pairs, true).split('\n')[1].split('\t').at(-1)).toBe('6')
  expect(sections([entry])[0].notes.join(' ')).not.toContain('N =')
  if (method === 'KENDALL') return
  const spec = plotSchema.parse(linkedPlot(entry))
  expect(spec).toMatchObject({ missing: 'pairwise', correction: 'holm' })
  const chart = drawPlot(spec, rows, cols)
  expect(chart.table.slice(1).map((row) => row.at(-1))).toEqual(['6', '5', '0'])
  expect(chart.table[1].slice(2, 4)).toEqual([r.toFixed(3), p.toFixed(3)])
  expect(chart.table[3]).toEqual(['y', 'z', '—', '—', '0'])
  expect(chart.marks.some((m) => m.kind === 'text' && m.label === '0.886*')).toBe(p < 0.05)
  expect(chart.description).toContain('成对删除')
  const sparse = drawPlot(spec, rows.slice(0, 6), cols)
  expect(sparse.table[2]).toEqual(['x', 'z', '—', '—', '0'])
})

it('完全相关保留 Pearson 检验，省略未定义的 Fisher 区间', async () => {
  const entry = await run(
    'PEARSON_CORRELATION_TEST',
    { variable: ['x', 'y'], alpha: 0.05 },
    [1, 2, 3, 4, 5].map((x) => ({ x, y: -x })),
  )
  const pair = entry.tables?.find((t) => t.id === 'pairs')?.rows[0]
  expect(pair?.[2]).toMatchObject({ value: -1 })
  expect(pair?.[4]).toBe('需 |r| < 1')
})

it('偏相关按每对变量及所有控制变量共同选样，使用逐对自由度和默认 Holm 校正', async () => {
  const entry = await run('PARTIAL_CORRELATION', {
    variables,
    controls: ['w'],
    missing: 'pairwise',
  })
  const pairs = entry.tables?.[1]
  if (!pairs) throw new Error()
  expect(pairs.correction).toBe('Holm')
  expect(pairs.rows.map((row) => row.slice(-2))).toEqual([
    [5, 2],
    [4, 1],
    [0, '—'],
  ])
  expect(pairs.rows[0][2]).toMatchObject({ value: expect.closeTo(0.8386278693775348, 13) })
  expect(pairs.rows[0][6]).toMatchObject({ value: expect.closeTo(2 * 0.1613721306224652, 13) })
  expect(pairs.rows[1][3]).toBe('—')
  expect(pairs.rows[1][5]).toMatchObject({ value: expect.closeTo(0.3554685020326541, 13) })
})

const method = 'CORRELATION_DIFFERENCE'
const xy = { x: 'x', y: 'y' }
const resolve = (options: object) => validateForm(labels[method], { ...xy, ...options }, cols)

it('原有两独立组设置仍可使用，同一样本比较检查变量数、分组与重复列', () => {
  expect(resolve({ group: 'w' }).values).toMatchObject({ design: 'independent' })
  expect(() => resolve({ design: 'shared' })).toThrow()
  expect(() => resolve({ design: 'shared', z: 'z', group: 'w' })).toThrow()
  expect(() => resolve({ design: 'distinct', z: 'z' })).toThrow()
  expect(() => resolve({ design: 'distinct', z: 'z', w: 'x' })).toThrow()
})

it('独立组比较交代有效样本、缺失记录与相减方向', async () => {
  const complete = Array.from({ length: 10 }, (_, i) => ({ x: i, y: Math.sin(i), w: i % 2 }))
  const result = await run(method, { ...xy, group: 'w' }, [...complete, { x: 1, y: 3 }])
  expect(result.report).toContain('纳入 10 条完整记录，因缺失排除 1 条')
  expect(result.report).toContain('按 w 分组')
  expect(result.report).toContain('第一组减第二组')
  expect(result.tables?.[0].rows.map((row) => row[1])).toEqual([5, 5])
})

it('同一样本比较只纳入共同完整记录，逐对保留列序与未舍入估计值', async () => {
  const complete = Array.from({ length: 14 }, (_, i) => ({
    x: i + 1,
    y: Math.cos(i),
    z: Math.sin(i),
    w: i * i,
  }))
  const data = [...complete, { x: 19, y: 50, z: 2 }, { x: 20, y: 15, w: 0 }]
  const shared = await run(method, { ...xy, design: 'shared', z: 'z' }, data)
  expect(shared.columns).toEqual(variables)
  expect(shared.tables?.[1].rows[0][2]).toBe(12)
  expect(shared.report).toContain('Williams')
  expect(shared.tables?.[0].rows[1].slice(0, 2)).toEqual(['x', 'z'])
  try {
    setLanguage('en')
    const distinct = await run(method, { ...xy, design: 'distinct', z: 'z', w: 'w' }, data)
    expect(distinct.columns).toEqual([...variables, 'w'])
    expect(distinct.report).toContain('Dunn–Clark')
    expect(distinct.report).not.toMatch(/\p{Script=Han}/u)
    expect(distinct.tables?.[1].n).toBe(14)
    expect(distinct.tables?.[0].rows[1].slice(0, 2)).toEqual(['z', 'w'])
    const reverse = await run(method, { design: 'distinct', x: 'z', y: 'w', z: 'x', w: 'y' }, data)
    const first = distinct.tables?.[1].rows[0][0]
    if (typeof first !== 'object' || !('value' in first)) throw new Error()
    expect(reverse.tables?.[1].rows[0][0]).toMatchObject({ value: -first.value })
  } finally {
    setLanguage('zh')
  }
})
