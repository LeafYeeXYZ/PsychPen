import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test'

import { showCalculation, useAnalysisState } from '../src/hooks/useAnalysisState'
import { useData } from '../src/hooks/useData'
import { TOOLS_VIEW_SUB_PAGES_LABELS as tools } from '../src/hooks/useNav'
import type { Entry, SavedPlot } from '../src/lib/records/report'
import { empty, restore } from '../src/lib/records/storage'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('../src/lib/records/database', async () =>
  (await import('./fixtures/database')).memoryDatabase(storage),
)

const state = useData.getState
const rows = [{ x: 1 }, { x: 2 }, { x: 3 }]
function currentStudy() {
  const { study } = state()
  if (!study) throw new Error('未加载测试数据')
  return study
}

function analysis(created = 1): Entry {
  const study = currentStudy()
  return {
    id: String(created),
    study: study.id,
    revision: study.revision,
    method: 'DESCRIPTION',
    values: { variables: ['x'] },
    columns: ['x'],
    report: 'Mean = 2',
    inputRows: rows.length,
  }
}

function plot(): SavedPlot {
  return {
    id: 'plot',
    study: currentStudy().id,
    title: 'x',
    columns: ['x'],
    figure: { width: 300, height: 200, mm: 90, title: 'x', description: 'x', marks: [], table: [] },
  }
}

beforeEach(async () => {
  storage.clear()
  useData.setState(empty)
  await state().setData(rows)
})

afterEach(() => vi.unstubAllGlobals())

it('无数据时保留计算结果草稿，导入数据前仍确认未导出的更改', async () => {
  await state().setData(null)
  showCalculation(tools.SUMMARY, {}, { report: '## t\n\nt = 2.5' })
  const { calculation } = useAnalysisState.getState()
  if (!calculation) throw new Error('没有计算结果')
  expect(calculation.study).toBeNull()
  state().setReport([calculation])
  expect(await restore()).toMatchObject({
    data: null,
    study: null,
    report: [calculation],
    reportDirty: true,
  })
  const confirm = vi.fn().mockReturnValue(false)
  vi.stubGlobal('window', { confirm })
  expect(await state().setData(rows)).toBe(false)
  state().markExported()
  expect((await restore()).reportDirty).toBe(false)
  expect(await state().setData(rows)).toBe(true)
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(state().report).toEqual([])
  expect(() => state().setReport([calculation])).toThrow()
  showCalculation(tools.EFFECTS, {}, { report: '## d\n\nd = 0.5' })
  const next = useAnalysisState.getState().calculation
  if (!next) throw new Error('没有计算结果')
  const report = [analysis(), next, plot()]
  state().setReport(report)
  expect((await restore()).report).toEqual(report)
})

it('保留统计与绘图的加入顺序，筛选、变量修改和刷新都不改变快照', async () => {
  const report = [analysis(), plot(), analysis(2)]
  state().setReport(report)
  expect(state()).toMatchObject({ report, reportDirty: true })
  await state().setFilterExpression(':::x::: > 1')
  await state().updateData(state().dataCols.map((c) => ({ ...c, missingValues: [3] })))
  expect(state().report).toBe(report)
  expect(await restore()).toMatchObject({ report, reportDirty: true })
  state().markExported()
  expect(await restore()).toMatchObject({ report, reportDirty: false })
  state().setReport(report.slice(1))
  expect(await restore()).toMatchObject({ report: report.slice(1), reportDirty: true })
  state().setReport([])
  expect(await restore()).toMatchObject({ report: [], reportDirty: false })
})

it('只把当前数据的有效旧记录迁移一次，清空后再打开不会复原', async () => {
  storage.delete('report')
  const oldest = analysis(1)
  const newest = analysis(3)
  storage.set('records', [
    newest,
    null,
    { ...analysis(2), study: 'other' },
    { ...analysis(2), method: 'UNKNOWN' },
    { ...analysis(2), report: '' },
    { ...oldest, origin: 'replay', created: 1, recipe: currentStudy().recipe },
  ])
  const migrated = await restore()
  expect(migrated).toMatchObject({ report: [oldest, newest], reportDirty: true })
  expect(migrated.reportNotice).toContain('旧版分析记录')
  expect((await restore()).report).toEqual(migrated.report)
  useData.setState(migrated)
  state().setReport([])
  expect(await restore()).toMatchObject({ report: [], reportDirty: false, reportNotice: undefined })
})

it('替换数据前只对未导出报告确认，取消不切换或清除数据', async () => {
  const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
  vi.stubGlobal('window', { confirm })
  state().setReport([analysis()])
  const before = state()
  expect(await state().setData([{ y: 1 }])).toBe(false)
  expect(state()).toBe(before)
  expect((await restore()).report).toEqual(before.report)
  expect(await state().setData([{ y: 2 }])).toBe(true)
  expect(await restore()).toMatchObject({ data: [{ y: 2 }], report: [], reportDirty: false })
  await state().setData(rows)
  state().setReport([plot()])
  state().markExported()
  await state().setData(rows)
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(state().report).toEqual([])
  await state().setData(null)
  expect(storage.size).toBe(0)
})

it('不再截掉较早的结果，保存失败时仍可导出完整报告并提示用户', async () => {
  const report = Array.from({ length: 65 }, (_, index) => analysis(index))
  state().setReport(report)
  expect((await restore()).report).toEqual(report)
  storage.set('report', { study: 'other', report: [] })
  const next = [...report, plot()]
  state().setReport(next)
  await vi.waitFor(() => expect(state().reportNotice).toContain('导出'))
  expect(state().report).toEqual(next)
  expect(storage.get('report')).toEqual({ study: 'other', report: [] })
})

it('旧草稿不能覆盖另一页面保存的报告，刷新前仍可导出本页草稿', async () => {
  const stale = state()
  const current = [analysis(2)]
  state().setReport(current)
  expect((await restore()).report).toEqual(current)
  useData.setState(stale)
  const old = [analysis(1)]
  state().setReport(old)
  await vi.waitFor(() => expect(state().reportNotice).toContain('导出'))
  expect(state().report).toEqual(old)
  await expect(state().setData(null)).rejects.toThrow('其他页面')
  expect((await restore()).report).toEqual(current)
})

it('快速连续保存时，保留本页最新版本，清除数据后旧页面不能恢复报告', async () => {
  const old = [analysis(1)]
  state().setReport(old)
  state().setReport([...old, analysis(2)])
  state().markExported()
  expect(await restore()).toMatchObject({ report: [...old, analysis(2)], reportDirty: false })
  const stale = state()
  await state().setData(null)
  useData.setState(stale)
  state().setReport(old)
  await vi.waitFor(() => expect(state().reportNotice).toContain('导出'))
  expect(storage.size).toBe(0)
})
