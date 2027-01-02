import { readCsv } from 'psychpen/sheet'
import { expect, it } from 'vite-plus/test'

import { detailCsv } from '../src/lib/calculates/detailCsv'
import { calculate } from '../src/lib/calculates/pipeline'
import { runScreening } from '../src/lib/calculates/runScreening'
import { buildScreeningReport, screeningInput } from '../src/lib/calculates/screeningReport'
import { sourceRows } from '../src/lib/calculates/sourceRows'
import { setLanguage } from '../src/lib/locale'
import { screeningTool } from '../src/tools/funcs/statistics/screening'

const settings = {
  variables: ['a', 'b', 'c'],
  minRun: 2,
  maxSD: 0,
  missingPercent: 30,
  duration: 'time',
  minTime: 10,
  maxTime: 20,
  attention: [
    { variable: 'check', expected: 'OK' },
    { variable: 'c', expected: '3' },
  ],
}
const signal = new AbortController().signal

it('preserves the side of each screening threshold and explains unavailable SDs', () => {
  const result = buildScreeningReport(
    screeningInput([{ a: 1, b: 2 }, { a: 1 }], {
      variables: ['a', 'b', 'c'],
      maxSD: 0.71,
      missingPercent: 33.33,
    }),
  )
  expect(result.report).toContain('| 0.707 | 33.333 |')
  expect(result.report).toContain('少于两题时无定义')
})

it('uses source positions for filtered records and every duplicate, without changing rows', async () => {
  const data = [
    { a: 1, b: 2, c: 3, time: 10, check: 'OK' },
    { a: 1, b: 2, c: 3, time: 20, check: 'OK' },
    { a: 1, b: -99, c: 1, time: 8 },
    { a: 1, b: 2, c: 3, time: 10, check: 'OK' },
    { a: 2, b: 3, c: 1, time: 20, check: 'OK' },
    { a: 3, b: 2, c: 1, time: 20, check: 'OK' },
  ]
  const { dataCols, unfiltered } = calculate(
    Object.keys(data[0]).map((name) => (name === 'b' ? { name, missingValues: [-99] } : { name })),
    data,
  )
  const rows = unfiltered.slice(1)
  const before = structuredClone(rows)
  const indices = sourceRows(rows, unfiltered)
  expect(indices).toEqual([2, 3, 4, 5, 6])
  expect(sourceRows(before, unfiltered)).toBeUndefined()
  expect(sourceRows(rows)).toBeUndefined()
  const output = buildScreeningReport(screeningInput(rows, settings, indices))
  expect(output.report).toContain('共 5 条记录，5 条需核查')
  expect(output.tables[0].rows.map((row) => row[2])).toEqual([0, 1, 1, 3, 1, 2])
  expect(output.tables[1].rows.map((row) => row[0])).toEqual(indices)
  expect(output.tables[1].rows[1]).toEqual([
    3,
    1,
    { kind: 'formatted', value: 0, markdown: '0.00' },
    { kind: 'formatted', value: expect.closeTo(100 / 3, 12), markdown: '33.33' },
    8,
    'check、c',
    '—',
    '低标准差、缺失率、注意力检测未通过、时长异常',
  ])
  const csv = await output.attachment.text()
  expect(csv).toContain('2,1,1,0,20,,2,疑似重复')
  expect(csv).toContain('4,1,1,0,10,,2,疑似重复')
  const result = await screeningTool.execute(settings, { rows, cols: dataCols, signal })
  expect(result.report).toContain('筛选后行号')
  const replay = screeningTool.resolve(result.values, dataCols)
  expect(replay.columns).toEqual(['a', 'b', 'c', 'time', 'check'])
  expect((await runScreening(rows, replay.values, signal)).report).toBe(result.report)
  expect(rows).toEqual(before)
})

it('shows a bounded flagged preview and keeps the complete CSV including unflagged rows', async () => {
  const rows = Array.from({ length: 4100 }, (_, i) => ({ a: 1, b: i ? 1 : 2 }))
  const output = await runScreening(rows, { variables: ['a', 'b'] }, signal)
  expect(output.tables[1].rows).toHaveLength(30)
  const text = await output.attachment.text()
  expect(text.trim().split('\r\n')).toHaveLength(4101)
  expect(text).toContain('4100,2,0,0,2,连续同答、疑似重复')
  expect(text).toContain(String(Math.sqrt(0.5)))
  const clean = await runScreening(rows.slice(0, 1), { variables: ['a', 'b'] }, signal)
  expect(clean.tables).toHaveLength(1)
  expect(clean.report).toContain('0 条需核查')
})

it('preserves quoted values, protects text formulas and leaves negative numbers numeric', async () => {
  const blob = detailCsv(['a', 'b', 'c', 'd'], [['x,"y"', ' =a', -1, undefined]])
  const csv = await blob.text()
  expect(csv).toContain(`"x,""y""",' =a,-1,`)
  const { rows } = await readCsv(new Uint8Array(await blob.arrayBuffer()))
  expect(rows[0]).toMatchObject({ a: 'x,"y"', b: "' =a", c: -1 })
})

it('escapes names in both languages, rejects repeated fields, and honours cancellation', async () => {
  const rows = [{ 'a|b': 1, c: 2, '<x>': 'wrong' }]
  const variables = ['a|b', 'c']
  const attention = [{ variable: '<x>', expected: 'a|b' }]
  try {
    setLanguage('en')
    const result = await runScreening(rows, { variables, attention }, signal)
    expect(result.report).toContain('a\\|b')
    expect(result.report).toContain('\\<x\\>')
    expect(result.report).not.toMatch(/\p{Script=Han}/u)
    expect(await result.attachment.text()).toContain('Failed attention check')
    expect(() =>
      screeningInput(rows, { variables, attention: [...attention, ...attention] }),
    ).toThrow()
    expect(() => screeningInput(rows, { variables, duration: 'c' })).toThrow()
    expect(() => runScreening(rows, { variables }, AbortSignal.abort())).toThrow()
  } finally {
    setLanguage('zh')
  }
})
