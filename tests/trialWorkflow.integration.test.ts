import { afterEach, expect, it } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { peerAnovaFit } from '../src/lib/calculates/analysisReports'
import { prepareVariableChange } from '../src/lib/calculates/variableActions'
import { setLanguage } from '../src/lib/locale'
import { replaySteps } from '../src/lib/records/recipe'
import { combine } from '../src/lib/sheet/combine'
import { loadRows } from '../src/lib/sheet/load'
import { previewExperiment, trialTable } from '../src/lib/study/experimentPreview'

const state = useData.getState
afterEach(() => setLanguage('zh'))

it('合并沿用筛选和列设置，已生成列固定为当前值，报告和原表还原互不影响', async () => {
  useData.setState({ temporary: true })
  await state().setData([
    { id: 1, x: 10 },
    { id: 2, x: 20 },
    { id: 3, x: 30 },
  ])
  const { columns } = prepareVariableChange(state().dataCols, {
    kind: 'subVariables',
    names: ['x'],
    subVars: { center: true },
  })
  await state().updateData(columns, [{ name: 'id', role: '被试 ID' }])
  await state().addNewVar('double', ':::x::: * 2')
  await state().setFilterExpression(':::x_中心化::: > 0', 87)
  const { study, data, revision, dataCols } = state()
  if (!study || !data) throw new Error()
  state().setReport([{ id: 'old', title: 'Summary', study: study.id, report: 'Original' }])
  const { sheet } = combine({
    kind: 'merge',
    left: 'id',
    right: 'pid',
    current: { name: 'original', rows: data, cols: dataCols, fields: study.fields },
    incoming: {
      name: 'additional',
      rows: [
        { pid: 1, x: 5 },
        { pid: 3, x: 9 },
      ],
      cols: [{ name: 'pid' }, { name: 'x' }],
      fields: [{ name: 'x', label: 'new' }],
    },
  })
  const before = state()
  await expect(state().applyCombination(sheet, revision - 1)).rejects.toThrow('重新预览')
  expect(state()).toBe(before)
  await state().applyCombination(sheet, revision)
  expect(state().study?.fields).toEqual([
    { name: 'id', role: '被试 ID' },
    { name: 'x_2', label: 'new' },
  ])
  expect(state().dataRows).toMatchObject([{ id: 3, x_中心化: 10, double: 60, x_2: 9 }])
  expect(state().study?.recipe.seed).toBe(87)
  expect(state().report).toBe(before.report)
  expect(state().reportDirty).toBe(true)
  await state().restoreSource()
  expect(state().dataRows).toHaveLength(3)
  expect(state().dataRows[0]).toEqual({ id: 1, x: 10, double: 20, x_2: 5 })
  expect(state().report).toBe(before.report)
})

it.each(['en', 'zh'] as const)(
  '多批 CSV → 试次核查 → 宽表 → 重复测量方差分析与重放，%s',
  async (lang) => {
    setLanguage(lang)
    useData.setState({ temporary: true })
    const batches = await Promise.all(
      [
        [300, 340],
        [390, 410],
        [310, 390],
        [380, 420],
      ].map(async ([a, b], i) => {
        const name = 'p' + i + '.csv'
        const file = new File(
          [
            'condition,rt,acc,practice\nA,120,1,1\nA,' +
              a +
              ',1,0\nB,' +
              b +
              ',1,0\nB,10,1,0\nB,350,0,0\nB,,,0',
          ],
          name,
        )
        return { name, ...(await loadRows(file)) }
      }),
    )
    const { sheet } = combine({ kind: 'append', batches, source: true, id: '' })
    await state().setData(sheet)
    const subject = sheet.cols[0].name
    const preview = await previewExperiment(
      {
        subject,
        conditions: ['condition'],
        rt: 'rt',
        minRT: 100,
        practice: { column: 'practice', value: '1' },
        outcome: { column: 'acc', correct: '1', error: '0' },
        contrasts: [{ metric: 'mean', left: ['B'], right: ['A'] }],
      },
      new AbortController().signal,
    )
    expect(preview.counts).toMatchObject({
      valid: 8,
      practice: 4,
      tooFast: 4,
      error: 4,
      omission: 4,
    })
    expect(preview.result.long[1]).toMatchObject({
      accuracy: 0.5,
      errorRate: 0.25,
      omissionRate: 0.25,
      valid: 1,
    })
    const wide = trialTable(preview, 'wide')
    expect(wide.head.slice(0, 4).map((_, j) => wide.cell(0, j))).toEqual(['p0.csv', 40, 300, 340])
    await state().applyExperiment(preview, 'wide')
    const { dataRows, base, study } = state()
    if (!base || !study) throw new Error()
    expect(base).toEqual(sheet.rows)
    const { model, report } = peerAnovaFit(dataRows, { value: wide.head.slice(2, 4) })
    expect(model.f).toBeCloseTo(12.789473684210526, 10)
    expect(report).toContain(lang === 'en' ? 'Repeated measures ANOVA' : '重复测量方差分析')
    setLanguage(lang === 'en' ? 'zh' : 'en')
    expect(replaySteps(base, study.recipe).data).toEqual(dataRows)
    const review = await previewExperiment(undefined, new AbortController().signal)
    expect(review.reasons).toEqual(preview.reasons)
    await state().restoreSource()
    expect(state().dataRows).toEqual(sheet.rows)
  },
)
