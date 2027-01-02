import { expect, it } from 'vite-plus/test'

import { runOutliers } from '../src/lib/calculates/runOutliers'
import { sections } from '../src/lib/publication/book'
import { sectionData, wordBlocks } from '../src/lib/publication/content'
import { validateForm } from '../src/lib/records/parameters'
import { newStudy } from '../src/lib/records/recipe'
import { entryOf } from '../src/lib/records/report'
import { outliersTool } from '../src/tools/funcs/statistics/outliers'
import type { Variable } from '../src/types'

const x = [1, 2, 3, undefined, 4, 5, 6, 7, 8, 9, 10, 11, 36]
const y = [0, 1, 1, 9, 0, -2, 0, 3, 0, 0, -1, undefined, 2]
const rows = x.map((v, i) => ({ x: v, y: y[i] }))
const cols: Variable[] = ['x', 'y'].map((name) => ({ name, type: '等距或等比数据' }))
const signal = new AbortController().signal

it('keeps source positions and full precision through the outlier report and CSV', async () => {
  const source = [{ x: 0, y: 0 }, ...rows]
  const original = structuredClone(source)
  const result = await runOutliers(rows, { variables: ['x', 'y'], alpha: 0.05 }, signal, source)
  expect(source).toEqual(original)
  expect(result.report).toContain('13 条记录中有 3 条被标记')
  expect(result.report).toContain('各列分别使用有效值')
  expect(result.report).toContain('马氏距离采用完整记录的样本协方差')
  expect(result.report).not.toMatch(/NaN|undefined/)
  expect(result.tables?.find((t) => t.id === 'mahalanobisRows')?.rows[0]).toMatchObject([
    14,
    { value: expect.closeTo(Math.sqrt(8.335961853465621), 12) },
    { value: expect.closeTo(8.335961853465621, 12) },
    { value: expect.closeTo(0.01548349088723327, 12), alpha: 0.05 },
  ])
  expect(
    result.tables?.find((t) => t.id === 'outlierRows')?.rows.map((r) => r.slice(0, 3)),
  ).toMatchObject([
    [5, 'y', { value: 9 }],
    [7, 'y', { value: -2 }],
    [14, 'x', { value: 36 }],
  ])
  const csv = await result.attachment?.text()
  expect(csv).not.toMatch(/NaN|undefined/)
  const lines = csv?.trim().split('\r\n')
  expect(lines).toHaveLength(14)
  expect(lines?.[4]).toMatch(/^5,1,,,,,9,.*IQR \/ MAD,,,,$/)
  expect(lines?.[13]).toMatch(/^14,1,36,.*IQR \/ MAD,.*1$/)
})

it('keeps both tails distinguishable from the selected Z cutoff', async () => {
  const result = await runOutliers(
    [{ x: 0 }, { x: 1 }],
    { variables: ['x'], methods: ['z'], z: Number(Math.SQRT1_2.toFixed(3)) },
    signal,
  )
  expect(result.report).toContain('| -0.7071 |')
  expect(result.report).toContain('| 0.7071 |')
})

it('keeps the rounded IQR fence below a flagged value', async () => {
  const result = await runOutliers(
    [0, 1, 2, 2.9999, 6].map((v) => ({ x: v })),
    { variables: ['x'], methods: ['iqr'] },
    signal,
  )
  expect(result.report).toMatch(/5\.999\d+\]/)
  expect(result.report).toContain('| 6.000 | IQR |')
})

it('round-trips custom assistant thresholds, row decisions and Word table columns', async () => {
  const raw = { variables: ['x', 'y'], z: 2.9, alpha: 0.05 }
  const output = await outliersTool.execute(raw, { cols, rows, signal })
  const { columns, values } = validateForm(output.method, output.values, cols)
  expect(values).toEqual(output.values)
  const entry = entryOf(output, columns, newStudy(rows, cols), rows)
  expect(entry.method).toBe('OUTLIERS')
  expect(entry).not.toHaveProperty('attachment')
  const repeated = await outliersTool.execute(entry.values, { cols, rows, signal })
  expect(repeated.report).toEqual(entry.report)
  expect(repeated.tables).toEqual(entry.tables)
  const grids = wordBlocks(sections([entry]).map((section) => sectionData(section))).filter(
    (b) => b.kind === 'grid',
  )
  expect(grids.map((g) => g.headers.length)).toEqual([6, 5, 4, 6])
  expect(grids[0].headers[2]).toContain('|Z|')
  expect(grids[0].rows[0][2]).toBe('1')
})

it('distinguishes unavailable checks, missing scores and unflagged observations', async () => {
  const result = await runOutliers(
    [{ x: undefined }, { x: 1 }, { x: 1 }],
    { variables: ['x'], methods: ['mad'] },
    signal,
  )
  expect(result.report).toContain('无法判定')
  expect((await result.attachment?.text())?.split('\r\n')[2]).toBe('2,,1,,')
  const singular = await runOutliers(
    [
      { x: 0, y: 0 },
      { x: 1, y: 2 },
      { x: 2, y: 4 },
    ],
    { variables: ['x', 'y'], methods: ['mahalanobis'] },
    signal,
  )
  expect(singular.report).toContain('共线')
  expect(singular.report).not.toContain('0 条被标记')
  const many = Array.from({ length: 80 }, (_, i) => ({ x: i % 2 }))
  const capped = await runOutliers(many, { variables: ['x'], methods: ['z'], z: 0.5 }, signal)
  expect(capped.tables?.at(-1)?.rows).toHaveLength(30)
  expect(capped.report).toContain('完整结果可下载')
  expect((await capped.attachment?.text())?.trim().split('\r\n')).toHaveLength(81)
})

it('rejects duplicate and nonnumeric fields and respects cancellation', async () => {
  await expect(runOutliers(rows, { variables: ['x', 'x'] }, signal)).rejects.toThrow()
  await expect(runOutliers([{ x: 'text' }], { variables: ['x'] }, signal)).rejects.toThrow()
  await expect(runOutliers(rows, { variables: ['x'] }, AbortSignal.abort())).rejects.toThrow()
  expect(() => outliersTool.resolve({ variables: ['x'], alpha: 0 }, cols)).toThrow()
})
