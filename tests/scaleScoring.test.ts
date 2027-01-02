import { readSheet, writeSheet } from 'psychpen/sheet'
import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { setLanguage } from '../src/lib/locale'
import { replaySteps } from '../src/lib/records/recipe'
import { scaleTemplate } from '../src/lib/study/scaleSchema'
import { captureRule, type ScaleRule } from '../src/lib/study/score'
import { Funcs } from '../src/tools/enum'
import { prepareVariableAction } from '../src/tools/variableActions'

const original = [
  { Q1: 1, Q2: 2, Q3: 3, Q4: 5 },
  { Q1: 2, Q2: 99, Q3: 2, Q4: 1 },
  { Q1: 4, Q2: 3, Q3: 6, Q4: 2 },
]
const legacy: ScaleRule = {
  name: 'A',
  items: ['Q1', 'Q2', 'Q3'],
  reverse: ['Q2'],
  lower: 1,
  upper: 5,
  aggregate: 'sum',
  minimum: 3,
  missing: [],
}
const a: ScaleRule = {
  ...legacy,
  dimensions: [{ name: 'A1', items: ['Q1', 'Q2'], minimum: 1, aggregate: 'mean' }],
}
const b: ScaleRule = {
  ...legacy,
  name: 'B',
  items: ['Q3', 'Q4'],
  reverse: ['Q4'],
  minimum: 1,
}
const state = useData.getState
describe('batch scoring', () => {
  beforeEach(async () => {
    useData.setState({ temporary: true })
    await state().setData(original)
    await state().updateData(
      state().dataCols.map((col) =>
        col.name === 'Q2' ? { ...col, missingValues: [99], missingMethod: '均值插值' } : col,
      ),
    )
  })
  afterEach(() => setLanguage('zh'))
  it('loads old and batch templates, applies all scales once and replays after revision', async () => {
    expect(scaleTemplate.parse(legacy)).toEqual(legacy)
    expect(scaleTemplate.parse([a, b])).toEqual([a, b])
    expect(scaleTemplate.safeParse([]).success).toBe(false)
    const before = state().revision
    await state().applyScale([a, b].map((rule) => captureRule(rule, state().dataCols)))
    expect(state().revision).toBe(before + 1)
    expect(state().study?.lastScales).toEqual(['A', 'B'])
    expect(state().dataRows.map(({ A, A1, B }) => [A, A1, B])).toEqual([
      [8, 2.5, 4],
      [undefined, 2, 7],
      [undefined, 3.5, undefined],
    ])
    expect(state().dataRows[1]).toMatchObject({ A_Q2: undefined, A1_核查: '缺失 Q2' })
    expect(state().dataRows[2].A1_核查).toBe('正常')
    const recipe = state().study?.recipe
    if (!recipe) throw new Error('No recipe')
    const replayed = replaySteps(original, JSON.parse(JSON.stringify(recipe)))
    expect(replayed.data).toEqual(state().data)
    expect(replayed.columns.map((col) => col.name)).toEqual(state().dataCols.map((col) => col.name))
    await state().addNewVar('double', ':::A1::: * 2')
    await state().setFilterExpression(':::double::: > 4')
    expect(state().dataRows).toHaveLength(2)
    await state().applyScale([{ ...a, reverse: [] }, b], true)
    expect(state().dataRows).toHaveLength(1)
    expect(state().dataRows[0].double).toBe(7)
    await state().restoreSource()
    expect(state().data).toEqual(original)
  })
  it('revises a legacy score and adds another scale without altering old check labels', async () => {
    await state().applyScale(legacy)
    setLanguage('en')
    const action = prepareVariableAction(
      Funcs.SCORE_SCALES,
      { scales: [a, b], replace: true },
      state().dataCols,
    )
    expect(action.summary).toContain('A1')
    expect(state().dataRows[0].A1).toBeUndefined()
    await action.run()
    expect(state().dataRows[0]).toMatchObject({ A1: 2.5, A1_核查: '正常', B_check: 'OK' })
    for (const format of ['xlsx', 'csv', 'json'] as const) {
      const encoded = await writeSheet(state().dataRows, format)
      const exported = await readSheet(encoded, format)
      expect(exported.rows[0]).toMatchObject({
        A: 8,
        A1: 2.5,
        A1_核查: '正常',
        B: 4,
        B_check: 'OK',
      })
    }
  })
  it('leaves the entire dataset unchanged on duplicate, invalid or conflicting revisions', async () => {
    await state().applyScale(a)
    const before = state()
    for (const rule of [
      { ...b, name: 'A1' },
      { ...b, name: 'Q1' },
      { ...b, minimum: 10 },
    ]) {
      await expect(state().applyScale([a, rule], true)).rejects.toThrow()
      expect(state()).toBe(before)
    }
    expect(() =>
      prepareVariableAction(Funcs.SCORE_SCALES, { scales: [a] }, state().dataCols),
    ).toThrow('重名')
  })
})
