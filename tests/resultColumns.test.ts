import { beforeEach, expect, it } from 'vite-plus/test'

import { showAnalysis, useAnalysisState } from '../src/hooks/useAnalysisState'
import { useData } from '../src/hooks/useData'
import { buildClustering } from '../src/lib/calculates/clusteringReport'
import { buildDiscriminant } from '../src/lib/calculates/discriminantReport'
import { buildCCA, buildPCA } from '../src/lib/calculates/ordinationReport'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { replaySteps } from '../src/lib/records/recipe'
import { entryOf, isCurrent } from '../src/lib/records/report'
import { alignResults } from '../src/lib/study/resultColumns'
import type { DataRow } from '../src/types'

const state = useData.getState
const source = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  x: Math.sin(i) + i,
  y: i === 7 ? -99 : Math.cos(i) - i,
  group: i % 2 ? 'A' : 'B',
  PC1: 77,
}))
const variables = ['x', 'y']

beforeEach(async () => {
  useData.setState({ temporary: true })
  await state().setData(source)
  await state().updateData(
    state().dataCols.map((col) => (col.name === 'y' ? { ...col, missingValues: [-99] } : col)),
  )
  await state().setFilterExpression(':::id::: > 3')
})

for (const [method, run] of [
  [labels.PCA, (rows: DataRow[]) => buildPCA(rows, { variables, matrix: 'correlation' })],
  [labels.CCA, (rows: DataRow[]) => buildCCA(rows, { x: ['x'], y: ['y'] })],
  [
    labels.CLUSTERING,
    (rows: DataRow[]) =>
      buildClustering(rows, { variables, method: 'hierarchical', clusters: 3, scale: 'z' }),
  ],
  [
    labels.CLUSTERING,
    (rows: DataRow[]) =>
      buildClustering(rows, { variables, method: 'kmeans', seed: 0, clusters: 2, scale: 'raw' }),
  ],
  [
    labels.DISCRIMINANT,
    (rows: DataRow[]) =>
      buildDiscriminant(rows, {
        variables,
        group: 'group',
        method: 'qda',
        prior: 'equal',
        seed: 0,
      }),
  ],
] as const) {
  it(method + ' 按筛选前行号添加完整精度的列，缺失和筛除行留空', async () => {
    const { study, dataRows } = state()
    if (!study) throw new Error('Missing study')
    const result = run(dataRows)
    const analysis = { ...result, method, values: {} }
    const entry = entryOf(analysis, variables, study, dataRows)
    expect(entry).not.toHaveProperty('derived')
    showAnalysis({ ...analysis, entry })
    const names = await state().saveResults(entry, result.derived)
    expect(useAnalysisState.getState().report).toBe(result.report)
    expect(useAnalysisState.getState().derived).toBeUndefined()
    expect(isCurrent(entry, state().study)).toBe(false)
    expect(state().data?.every((row) => row.PC1 === 77)).toBe(true)
    if (method === labels.PCA) expect(names[0]).toBe('PC1_2')
    await expect(state().saveResults(entry, result.derived)).rejects.toThrow('数据已变更')
    await state().setFilterExpression('')
    for (const [j, name] of names.entries()) {
      const expected = source.map((_, i) =>
        i < 4 || i === 7 ? undefined : result.derived[j].values[i - 4],
      )
      expect(state().dataRows.map((row) => row[name])).toEqual(expected)
    }
    const recipe = state().study?.recipe
    if (!recipe) throw new Error('Missing recipe')
    expect(replaySteps(source, recipe).data).toEqual(state().data)
    await state().restoreSource()
    expect(state().data).toEqual(source)
  })
}

it('无法对应旧快照中的原始行号时拒绝保存，避免错行', () => {
  const { dataRows, dataCols } = state()
  const columns = [{ name: 'Cluster', values: dataRows.map(() => 1) }]
  expect(() => alignResults({ data: source, dataRows, dataCols }, 'id', columns)).toThrow(
    '原始记录',
  )
})

it('层次聚类在复制大样本或创建后台任务之前按完整个案数拦截', async () => {
  const { clusteringReport } = await import('../src/lib/calculates/runMultivariate')
  const rows = Array.from({ length: 5002 }, (_, i) => ({ x: i, y: i === 0 ? undefined : i }))
  expect(() =>
    clusteringReport(
      rows,
      { variables, method: 'hierarchical', clusters: 2, scale: 'z' },
      new AbortController().signal,
    ),
  ).toThrow('5000')
})
