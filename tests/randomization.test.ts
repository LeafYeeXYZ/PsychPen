import { readSheet, writeSheet } from 'psychpen/sheet'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { calculate } from '../src/lib/calculates/pipeline'
import { setLanguage } from '../src/lib/locale'
import { replaySteps } from '../src/lib/records/recipe'
import { restore } from '../src/lib/records/storage'
import type { RandomSettings } from '../src/lib/study/randomization'
import { drawnRows, previewRandom } from '../src/lib/study/randomPreview'
import { Funcs } from '../src/tools/enum'
import { executeTool } from '../src/tools/executeTool'
import { call } from './fixtures/responses'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  getMany: (keys: string[]) =>
    Promise.resolve(structuredClone(keys.map((key) => storage.get(key)))),
  setMany: (pairs: [string, unknown][]) =>
    Promise.resolve(pairs.forEach(([key, value]) => storage.set(key, structuredClone(value)))),
  update: (key: string, change: (old: unknown) => unknown) =>
    Promise.resolve(storage.set(key, structuredClone(change(storage.get(key))))),
}))
vi.mock('../src/hooks/useStates', () => ({
  useStates: { getState: () => ({ disabled: false, setDisabled: vi.fn() }) },
}))

const state = useData.getState
const source = [1, 1, 1, 2, 2, 99, undefined].map((block, index) => ({
  block,
  id: index ? '00' + index : '001',
  row: index + 1,
  'Original row': 'preserved',
  筛选前行号: '保留',
}))
const signal = new AbortController().signal
const sample: RandomSettings = {
  name: 'result',
  id: 'id',
  stratum: 'block',
  seed: 0,
  plan: { kind: 'sample', size: 20, replacement: true },
}
const preview = (change: Partial<RandomSettings> = {}) =>
  previewRandom({ ...sample, ...change }, signal)

beforeEach(async () => {
  await state().setData(source)
  await state().updateData(
    state().dataCols.map((column) =>
      column.name === 'block'
        ? { ...column, missingRange: [90, 100], missingMethod: '均值插值' }
        : column,
    ),
  )
  await state().setFilterExpression(':::row::: > 1', 432)
})
afterEach(() => setLanguage('zh'))

it.each(['zh', 'en'] as const)(
  'previews, exports repeated rows, saves and restores a filtered sample (%s)',
  async (language) => {
    setLanguage(language)
    const study = state().study
    if (!study) throw new Error('Missing study')
    const entry = { study: study.id, id: 'past', title: 'Stored result', report: 'Before sampling' }
    state().setReport([entry])
    const before = state()
    const result = await preview()
    expect(state()).toBe(before)
    expect(result).toMatchObject({ eligible: 4, filtered: 1, missing: 2 })
    expect(result.allocation.strata.map((s) => s.totals)).toEqual([[10], [10]])
    expect(result.allocation.draws).toEqual((await preview()).allocation.draws)
    const values = result.allocation.values
    expect(values).toEqual([
      undefined,
      ...[1, 2, 3, 4].map((i) => result.allocation.draws.filter((row) => i === row).length),
      undefined,
      undefined,
    ])
    expect(new Set(result.allocation.draws).size).toBe(result.distinct)
    const exported = await readSheet(await writeSheet(drawnRows(result), 'xlsx'), 'xlsx')
    const key = language === 'zh' ? '筛选前行号_2' : 'Original row_2'
    expect(exported.rows).toEqual(
      result.allocation.draws.map((i) => ({ [key]: i + 1, ...source[i] })),
    )
    expect(state()).toBe(before)
    await state().applyRandom(result)
    expect(state().revision).toBe(before.revision + 1)
    expect(state().data).toEqual(source.map((row, i) => ({ result: values[i], ...row })))
    expect(state().filterExpression).toBe(before.filterExpression)
    expect(state().dataRows).toHaveLength(6)
    expect(state().study?.id).toBe(before.study?.id)
    await expect(state().applyRandom(result)).rejects.toThrow()
    expect(() => drawnRows(result)).toThrow()
    await state().setFilterExpression('')
    expect(state().dataRows.map((row) => row.result)).toEqual(values)
    const saved = await restore()
    expect(saved.dataRows).toEqual(state().dataRows)
    expect(saved.report).toEqual([entry])
    const recipe = saved.study?.recipe
    if (!recipe) throw new Error('Expected saved recipe')
    expect(recipe.steps.at(-1)).toMatchObject({
      ...sample,
      filter: ':::row::: > 1',
      filterSeed: 432,
    })
    setLanguage(language === 'zh' ? 'en' : 'zh')
    const replayed = replaySteps(source, recipe)
    expect(calculate(replayed.columns, replayed.data).dataRows).toEqual(saved.dataRows)
    await state().restoreSource()
    expect(state().study?.recipe.steps).toEqual([])
    expect(state().data).toEqual(source)
    expect(state().report).toEqual([entry])
  },
)

it('retains random filters and downstream computations when replaying group assignments', async () => {
  await state().setFilterExpression('Math.random() < 0.95 && :::row::: > 1', 19)
  const first = await preview({ plan: { kind: 'equal', groups: 2 } })
  await state().applyRandom(first)
  const second = await preview({ ...first.step, name: 'second' })
  expect(second.allocation.values).toEqual(first.allocation.values)
  await state().applyRandom(second)
  await state().addNewVar('flag', ':::result::: === 1 ? 1 : 0')
  await state().setFilterExpression(':::flag::: === 1')
  const recipe = state().study?.recipe
  if (!recipe) throw new Error('Expected saved recipe')
  const replay = replaySteps(source, recipe)
  expect(replay.data).toEqual(state().data)
  expect(state().dataRows).toHaveLength(first.allocation.totals[0])
})

it('rechecks the original filter and refuses incompatible exact sizes on an upstream scoring revision', async () => {
  const rule = {
    name: 'scale',
    items: ['row'],
    reverse: [],
    minimum: 1,
    lower: 1,
    upper: 7,
    missing: [],
    aggregate: 'sum' as const,
  }
  await state().applyScale(rule)
  await state().setFilterExpression(':::scale::: <= 3')
  await state().applyRandom(
    await preview({ id: undefined, plan: { kind: 'counts', values: [1, 2] } }),
  )
  await state().setFilterExpression('')
  const before = state()
  await expect(state().applyScale({ ...rule, reverse: ['row'] }, true)).rejects.toThrow()
  expect(state()).toBe(before)
  expect(
    state()
      .dataRows.slice(3)
      .every((row) => row.result === undefined),
  ).toBe(true)
})

it('rejects stale previews, invalid IDs, columns, plans and empty samples without changing the table', async () => {
  const valid = await preview()
  await state().setFilterExpression('')
  const before = state()
  await expect(state().applyRandom(valid)).rejects.toThrow()
  await expect(preview()).rejects.toThrow('ID 重复')
  await expect(
    preview({
      id: undefined,
      stratum: undefined,
      plan: { kind: 'sample', size: 8, replacement: false },
    }),
  ).rejects.toThrow()
  for (const name of ['', 'id', '__proto__', '   '])
    await expect(preview({ name, id: undefined })).rejects.toThrow()
  await expect(preview({ stratum: 'absent' })).rejects.toThrow()
  await expect(preview({ id: 'block' })).rejects.toThrow()
  await expect(
    preview({ id: undefined, plan: { kind: 'counts', values: [1, 1] } }),
  ).rejects.toThrow()
  await expect(previewRandom(sample, AbortSignal.abort())).rejects.toThrow()
  expect(state()).toBe(before)
  await state().setFilterExpression(':::row::: > 5')
  await expect(preview({ id: undefined })).rejects.toThrow('分层变量全部缺失')
  await state().setFilterExpression(':::row::: > 6')
  await expect(preview({ id: 'block', stratum: undefined })).rejects.toThrow('ID 缺失')
  await state().setFilterExpression(':::row::: > 7')
  await expect(preview()).rejects.toThrow('筛选后没有可用记录')
})

it('requires assistant confirmation, rejects changed data and keeps individual IDs out of summaries', async () => {
  const input = { ...sample, plan: { kind: 'ratios', values: [1, 3] } }
  const request = call(Funcs.RANDOMIZE_ROWS, input)
  const before = state()
  const denied = await executeTool(request, signal, () => Promise.resolve(false))
  expect(denied.display.kind).toBe('declined')
  expect(denied.display.preview?.summary).toContain('1、3')
  expect(denied.display.preview?.summary).not.toContain('001')
  expect(state()).toBe(before)
  await expect(
    executeTool(request, signal, async () => {
      await state().setFilterExpression(before.filterExpression)
      return true
    }),
  ).rejects.toThrow('数据已变更')
  expect(state().data).toEqual(before.data)
  setLanguage('en')
  const accepted = await executeTool(request, signal, () => Promise.resolve(true))
  expect(accepted.display.kind).toBe('action')
  expect(accepted.display.preview?.summary).toContain('1, 3')
  expect(state().dataRows.filter((row) => row.result === 1)).toHaveLength(1)
  expect(state().dataRows.filter((row) => row.result === 2)).toHaveLength(3)
})
