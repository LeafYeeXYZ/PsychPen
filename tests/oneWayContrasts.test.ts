import { expect, it } from 'vite-plus/test'

import { runOneWay } from '../src/lib/calculates/runOneWay'
import { STATISTICS_SUB_PAGES_LABELS as methods } from '../src/lib/catalog'
import { setLanguage } from '../src/lib/locale'
import { sections, sheetText } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { analysisTools } from '../src/tools/funcs/statistics'
import type { DataRow, Variable } from '../src/types'

const rows: DataRow[] = [
  ...[2, 10, 11, 12].flatMap((g, i) => [0, 1, 2].map((x) => ({ g, y: 2 * i + x }))),
  { g: 9 },
  { y: 99 },
]
const cols: Variable[] = [{ name: 'g' }, { name: 'y', type: '等距或等比数据' }]
const base = { value: 'y', group: 'g' }
const levels = ['11', '2', '12', '10']
const signal = new AbortController().signal
const method = methods.ONE_WAY_ANOVA

it('计划比较按组名匹配系数，助手设置回放和导出保留未舍入结果', async () => {
  const tool = analysisTools.find((t) => t.method === method)
  if (!tool) throw new Error(method)
  const settings = { ...base, contrast: 'planned', levels, coefficients: [[0.5, -1, 0.5, 0]] }
  const result = await tool.execute(settings, { rows, cols, signal })
  const { columns, values } = validateForm(method, result.values, cols)
  expect(values).toEqual(settings)
  expect(columns).toEqual(['y', 'g'])
  const entry = entryOf(result, columns, newStudy(rows, cols), rows)
  const [test, weights] = entry.tables ?? []
  expect(test.n).toBe(12)
  expect(test.rows[0][1]).toMatchObject({ value: 5 })
  expect(test.rows[0][3]).toBe(8)
  expect(weights.rows).toEqual([
    ['2', -1],
    ['10', 0],
    ['11', 0.5],
    ['12', 0.5],
  ])
  const exact = sheetText(test, true).split('\n')[1].split('\t').map(Number)
  expect(exact[2]).toBeCloseTo(Math.SQRT1_2, 14)
  expect(exact[4]).toBeCloseTo(5 * Math.SQRT2, 13)
  expect(exact[6]).toBeLessThan(5)
  expect(exact[7]).toBeGreaterThan(5)
  const blocks = wordBlocks([sectionData(sections([entry])[0])])
  expect(blocks).toContainEqual(expect.objectContaining({ kind: 'detail', text: '计划比较' }))
})

it('正交对比和多项式趋势的组序、阶数与区间标记一致', async () => {
  setLanguage('en', false)
  try {
    const orthogonal = await runOneWay(
      rows,
      {
        ...base,
        contrast: 'orthogonal',
        levels,
        coefficients: [
          [0, -1, 0, 1],
          [1, 0, -1, 0],
        ],
      },
      signal,
    )
    expect(orthogonal.tables?.[0].rows.map((row) => row[1])).toMatchObject([
      { value: 2 },
      { value: -2 },
    ])
    expect(orthogonal.report).toContain('unadjusted')
    const trend = await runOneWay(
      rows,
      {
        ...base,
        contrast: 'polynomial',
        levels,
        scores: [3, 1, 4, 2],
      },
      signal,
    )
    expect(trend.tables?.[0].rows.map((row) => row[0])).toEqual(['Linear', 'Quadratic', 'Cubic'])
    expect(trend.tables?.[1].rows.map((row) => row[1])).toEqual([1, 2, 3, 4])
    expect(trend.report).not.toMatch(/\p{Script=Han}|NaN|undefined/u)
    const limited = await runOneWay(
      rows,
      { ...base, contrast: 'polynomial', levels, degree: 2 },
      signal,
    )
    expect(limited.tables?.[0].rows).toHaveLength(2)
    expect(limited.tables?.[1].rows.map((row) => row[1])).toEqual([2, 4, 1, 3])
  } finally {
    setLanguage('zh', false)
  }
})

it('Dunnett 按组名选择对照，差值及同时区间方向一致，允许与原事后检验并用', async () => {
  const result = await runOneWay(
    rows,
    { ...base, contrast: 'dunnett', control: '10', method: ['Tukey'] },
    signal,
  )
  expect(result.report).toContain('Tukey')
  expect(result.report).toContain('同时置信区间')
  const test = result.tables?.[0]
  expect(test?.rows.map((row) => row[0])).toEqual(['2 − 10', '11 − 10', '12 − 10'])
  expect(test?.rows.map((row) => row[1])).toMatchObject([{ value: -2 }, { value: 2 }, { value: 4 }])
  expect(test?.rows[0][5]).toEqual(test?.rows[1][5])
  expect(test?.rows[2][6]).toMatchObject({ kind: 'interval' })
})

it('拒绝无效组别、重复标签、缺失及不相容的对比参数；旧设置仍可运行', async () => {
  expect(validateForm(method, base, cols).values).toEqual(base)
  expect((await runOneWay(rows, base, signal)).report).not.toContain('Dunnett')
  for (const options of [
    { coefficients: [[-1, 1]] },
    { contrast: 'dunnett' },
    { contrast: 'polynomial', levels: ['2', '2'] },
    { contrast: 'planned', levels, coefficients: [[-1, 1]] },
    { contrast: 'orthogonal', levels, scores: [1, 2, 3, 4] },
  ])
    expect(() => validateForm(method, { ...base, ...options }, cols)).toThrow()
  await expect(
    runOneWay(rows, { ...base, contrast: 'dunnett', control: '9' }, signal),
  ).rejects.toThrow('对照组')
  await expect(
    runOneWay(rows, { ...base, contrast: 'polynomial', levels: ['2', '10', '11', '9'] }, signal),
  ).rejects.toThrow('有效组别')
  await expect(runOneWay(rows, base, AbortSignal.abort())).rejects.toThrow()
})
