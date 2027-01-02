import { readSheet, writeSheet } from 'psychpen/sheet'
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { activeWorkers } from '../src/lib/calculates/task'
import { setLanguage } from '../src/lib/locale'
import { replaySteps } from '../src/lib/records/recipe'
import { restore } from '../src/lib/records/storage'
import { materialize, type ExperimentSettings } from '../src/lib/study/experiment'
import {
  experimentSummary,
  previewExperiment,
  trialTable,
} from '../src/lib/study/experimentPreview'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  getMany: (keys: string[]) =>
    Promise.resolve(structuredClone(keys.map((key) => storage.get(key)))),
  setMany: (pairs: [string, unknown][]) =>
    Promise.resolve(pairs.forEach(([k, v]) => storage.set(k, structuredClone(v)))),
  update: (key: string, change: (old: unknown) => unknown) =>
    Promise.resolve(storage.set(key, structuredClone(change(storage.get(key))))),
}))

const state = useData.getState
const settings: ExperimentSettings = {
  subject: 'id',
  rt: 'rt',
  conditions: ['cond', 'block'],
  practice: { column: 'practice', value: 'Y' },
  outcome: { column: 'correct', correct: '1', error: '0', omission: '-1' },
  minRT: 100,
  maxRT: 999,
  trim: 'cell',
  sd: 1,
}
const source = [300, 300, 300, 300, 500, -99, 2000, 400, undefined, 60, 400, 200, 180, 190].map(
  (rt, i) => ({
    id: i === 13 ? undefined : '001',
    cond: i >= 11 ? 'B' : 'A',
    block: 1,
    practice: i === 1 ? 'Y' : 'N',
    correct: i === 7 ? 0 : i === 8 ? -1 : 1,
    rt,
    row: i + 1,
    'RT review': 'keep',
    反应时核查: '保留',
    'Mean RT': 'previous',
    反应时均值: '原列',
  }),
)
const signal = new AbortController().signal
const preview = (change: Partial<ExperimentSettings> = {}) =>
  previewExperiment({ ...settings, ...change }, signal)
beforeEach(async () => {
  await state().setData(source)
  await state().updateData(
    state().dataCols.map((c) =>
      c.name === 'rt' ? { ...c, missingValues: [-99], missingMethod: '均值插值' } : c,
    ),
    [{ name: 'id', role: '被试 ID' }],
  )
  await state().addNewVar('keep', ':::row::: > 1 ? 1 : 0')
  await state().setFilterExpression(':::keep::: === 1', 3)
})
afterEach(() => {
  setLanguage('zh')
  vi.unstubAllGlobals()
})

it.each(['zh', 'en'] as const)(
  'reviews recorded trials, exports all layouts and replays the saved long table (%s)',
  async (lang) => {
    setLanguage(lang)
    const study = state().study
    if (!study) throw new Error('Missing study')
    const report = [{ study: study.id, id: 'past', title: 'Previous', report: 'Original' }]
    state().setReport(report)
    const before = state()
    const saved = await preview()
    expect(state()).toBe(before)
    expect(saved.reasons).toEqual([
      'filtered',
      'practice',
      'valid',
      'valid',
      'outlier',
      'missingRT',
      'tooSlow',
      'error',
      'omission',
      'tooFast',
      'valid',
      'valid',
      'valid',
      'missingGroup',
    ])
    expect(saved.result.long[0]).toMatchObject({
      total: 9,
      valid: 3,
      mean: 1000 / 3,
      accuracy: 7 / 9,
      errorRate: 1 / 9,
      omissionRate: 1 / 9,
    })
    expect(experimentSummary(saved, 'long')).not.toContain('001')
    const audit = materialize(trialTable(saved, 'audit')).data
    const reviewName = lang === 'zh' ? '反应时核查' : 'RT review'
    expect(audit[0][reviewName]).toBe(lang === 'zh' ? '保留' : 'keep')
    expect(audit[0][reviewName + '_2']).toBe(lang === 'zh' ? '筛选排除' : 'Filtered out')
    expect(audit[5].rt).toBe(-99)
    expect(audit[5][reviewName + '_2']).toBe(lang === 'zh' ? '反应时缺失' : 'Missing RT')
    expect(before.dataRows[4].rt).not.toBe(-99)
    for (const layout of ['audit', 'long', 'wide'] as const) {
      const { data } = materialize(trialTable(saved, layout))
      const file = await writeSheet(data, 'xlsx')
      const exported = await readSheet(file, 'xlsx')
      expect(exported.rows).toEqual(data)
    }
    await before.applyExperiment(saved, 'long')
    const restored = await restore()
    expect(restored.report).toEqual(report)
    expect(restored.reportDirty).toBe(true)
    expect(restored.base).toEqual(source)
    expect(restored.filterExpression).toBe('')
    expect(restored.dataRows).toHaveLength(2)
    const mean = lang === 'zh' ? '反应时均值_2' : 'Mean RT_2'
    expect(restored.dataRows.map((r) => r[mean])).toEqual([1000 / 3, 190])
    if (!restored.study || !restored.base) throw new Error('Missing trial data')
    setLanguage(lang === 'zh' ? 'en' : 'zh')
    expect(replaySteps(restored.base, restored.study.recipe).data).toEqual(restored.dataRows)
    const history = await previewExperiment(undefined, signal)
    expect(history.reasons).toEqual(saved.reasons)
    expect(history.data).toEqual(before.data)
    await expect(state().applyExperiment(history, 'wide')).rejects.toThrow()
    await expect(state().applyExperiment(saved, 'wide')).rejects.toThrow()
    expect(() => trialTable(saved, 'audit')).toThrow()
    await state().restoreSource()
    expect(state().dataRows).toEqual(source)
    expect(state().report).toEqual(report)
  },
)

it('rejects conflicting columns, response codes and stale or empty previews without writing', async () => {
  const before = state()
  for (const change of [
    { subject: 'unknown' },
    { rt: 'id' },
    { conditions: ['cond', 'cond'] },
    { outcome: { column: 'correct', correct: '1', error: '1' } },
    { outcome: { column: 'correct', correct: '1', error: '0' } },
    { practice: { column: 'practice', value: ' ' } },
  ])
    await expect(preview(change)).rejects.toThrow()
  await expect(previewExperiment(settings, AbortSignal.abort())).rejects.toThrow()
  await expect(previewExperiment(undefined, signal)).rejects.toThrow()
  expect(state()).toBe(before)
  const result = await preview()
  await state().setFilterExpression(':::row::: === 2')
  const current = state()
  await expect(state().applyExperiment(result, 'wide')).rejects.toThrow()
  const empty = await preview()
  expect(empty.counts).toEqual({ filtered: 13, practice: 1 })
  expect(materialize(trialTable(empty, 'audit')).data).toHaveLength(14)
  await expect(state().applyExperiment(empty, 'long')).rejects.toThrow()
  expect(state()).toBe(current)
  await state().setFilterExpression(':::row::: === 999')
  await expect(preview()).rejects.toThrow('筛选后没有可用记录')
})

it('releases the analysis worker on cancellation', async () => {
  const terminate = vi.fn()
  class Waiting extends EventTarget {
    terminate = terminate
    postMessage() {}
  }
  vi.stubGlobal('Worker', Waiting)
  const before = state()
  const controller = new AbortController()
  const pending = previewExperiment(settings, controller.signal)
  expect(activeWorkers()).toBe(1)
  controller.abort()
  await expect(pending).rejects.toThrow()
  expect(activeWorkers()).toBe(0)
  expect(terminate).toHaveBeenCalledOnce()
  expect(state()).toBe(before)
})

it('reviews instruction rows without interpreting their contents as response codes', async () => {
  await state().setData([
    { id: '001', cond: 'A', block: 1, rt: 'Ready', practice: 'Y', correct: 'Example' },
    { id: '001', cond: undefined, block: 1, rt: 'Begin', practice: 'N', correct: 'Prompt' },
    { id: '001', cond: 'B', block: 1, rt: 415, practice: 'N', correct: 1 },
  ])
  expect((await preview()).reasons).toEqual(['practice', 'missingGroup', 'valid'])
  await expect(preview({ practice: undefined })).rejects.toThrow('第 1 行')
  await expect(preview({ practice: undefined, outcome: undefined })).rejects.toThrow('第 1 行')
})
