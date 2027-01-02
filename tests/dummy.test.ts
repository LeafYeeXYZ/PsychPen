import { readSheet, writeSheet } from 'psychpen/sheet'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { calculate } from '../src/lib/calculates/pipeline'
import { setLanguage } from '../src/lib/locale'
import { replaySteps } from '../src/lib/records/recipe'
import { restore } from '../src/lib/records/storage'
import { Funcs } from '../src/tools/enum'
import { variablePage } from '../src/tools/funcs/variable/info'
import { prepareVariableAction } from '../src/tools/variableActions'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  getMany: (keys: string[]) =>
    Promise.resolve(structuredClone(keys.map((key) => storage.get(key)))),
  setMany: (pairs: [string, unknown][]) =>
    Promise.resolve(pairs.forEach(([key, value]) => storage.set(key, structuredClone(value)))),
  update: (key: string, change: (old: unknown) => unknown) =>
    Promise.resolve(storage.set(key, structuredClone(change(storage.get(key))))),
}))

const state = useData.getState
const source = [1, 2, 3, undefined, 99, 2].map((g, i) => ({ id: i + 1, g }))
const prepare = (input: object) =>
  prepareVariableAction(Funcs.DUMMY_CODE, { variable: 'g', ...input }, state().dataCols)

beforeEach(async () => {
  await state().setData(source)
  await state().updateData(
    state().dataCols.map((col) =>
      col.name === 'g' ? { ...col, missingRange: [90, 100], missingMethod: '均值插值' } : col,
    ),
  )
})
afterEach(() => setLanguage('zh'))

it.each(['zh', 'en'] as const)(
  'uses observed categories before filtering, restores, replays and exports (%s)',
  async (language) => {
    setLanguage(language)
    await state().setFilterExpression(':::id::: > 1')
    const before = state()
    const action = prepare({ reference: 2 })
    expect(state()).toBe(before)
    expect(action.summary).toContain(language === 'zh' ? '参照组' : 'reference')
    await action.run()
    expect(state().data).toEqual(source)
    expect(
      state()
        .dataCols.slice(0, 2)
        .map((c) => c.name),
    ).toEqual(['g_1', 'g_3'])
    expect(state().unfiltered?.map((r) => [r.g, r.g_1, r.g_3])).toEqual([
      [1, 1, 0],
      [2, 0, 0],
      [3, 0, 1],
      [2, undefined, undefined],
      [2, undefined, undefined],
      [2, 0, 0],
    ])
    expect(state().dataRows).toHaveLength(5)
    expect(variablePage(state().dataCols).variables).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'g', dummy: { reference: '2', prefix: 'g' } }),
        expect.objectContaining({ name: 'g_1', dummySource: 'g', derived: true }),
      ]),
    )
    const saved = await restore()
    expect(saved.dataRows).toEqual(state().dataRows)
    if (!saved.study) throw new Error('Missing saved study')
    const recipe = saved.study.recipe
    const { columns, data } = replaySteps(source, recipe)
    setLanguage(language === 'zh' ? 'en' : 'zh')
    expect(calculate(columns, data, recipe.filter, recipe.seed).dataRows).toEqual(state().dataRows)
    for (const format of ['csv', 'xlsx'] as const) {
      const output = await writeSheet(state().dataRows, format)
      expect((await readSheet(output, format)).rows).toEqual(state().dataRows)
    }
  },
)

it('replaces coding, tracks missing settings and clears only the chosen indicator columns', async () => {
  await prepare({}).run()
  expect(state().dataCols.map((c) => c.name)).toContain('g_2')
  await prepare({ prefix: 'G', reference: '2' }).run()
  expect(state().dataCols.map((c) => c.name)).toEqual(['G_1', 'G_3', 'id', 'g'])
  await state().updateData(
    state().dataCols.map((col) =>
      col.name === 'g' ? { ...col, missingValues: ['3'], subVars: { center: true } } : col,
    ),
  )
  expect(state().dataCols.map((c) => c.name)).toEqual(['G_1', 'g_中心化', 'id', 'g'])
  expect(state().dataRows[2].G_1).toBeUndefined()
  await prepare({ clear: true }).run()
  expect(state().dataCols.map((c) => c.name)).toEqual(['g_中心化', 'id', 'g'])
  expect(state().data).toEqual(source)
})

it('rejects invalid changes before confirmation and prevents a stale filter from dropping a column', async () => {
  for (const input of [
    { variable: 'absent' },
    { reference: 99 },
    { prefix: ' ' },
    { clear: true },
    { clear: true, reference: 1 },
  ])
    expect(() => prepare(input)).toThrow()
  await prepare({}).run()
  expect(() => prepare({ variable: 'g_2' })).toThrow()
  await state().setFilterExpression(':::g_2::: === 1')
  const previous = state()
  await expect(prepare({ reference: 2 }).run()).rejects.toThrow()
  expect(state()).toBe(previous)
})

it('rejects name collisions and honors explicit prefixes for text labels', async () => {
  await state().setData([
    { g: 'A', g_B: 2 },
    { g: 'B', g_B: 1 },
    { g: 'C', g_B: 0 },
  ])
  expect(() => prepare({})).toThrow('g_B')
  await prepare({ prefix: 'group' }).run()
  expect(state().dataRows[1]).toMatchObject({ g_B: 1, group_B: 1, group_C: 0 })
})
