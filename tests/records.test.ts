import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { useData } from '../src/hooks/useData'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/hooks/useNav'
import { calculate } from '../src/lib/calculates/pipeline'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { replaySteps } from '../src/lib/records/recipe'
import {
  entryOf,
  isCurrent,
  methodId,
  recordColumns,
  type MethodId,
} from '../src/lib/records/report'
import { empty, restore } from '../src/lib/records/storage'
import { analysisTools } from '../src/tools/funcs/statistics'
import type { Variable } from '../src/types'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('../src/lib/records/database', async () =>
  (await import('./fixtures/database')).memoryDatabase(storage),
)

const pair = { variables: ['x', 'y'] }
const grouped = { value: 'y', group: 'g' }
const tFields = { expect: 0, alpha: 0.05, alternative: 'two.sided' }
const split = { dataVar: 'x', groupVar: 'g' }
const byGroup = { ...split, ...tFields }
const examples: Record<MethodId, object> = {
  MULTILEVEL_MODEL: { y: 'y', cluster: 'id', within: ['x'] },
  LINEAR_MIXED_MODEL: { y: 'y', subject: 'id', time: 't', group: 'g', reference: '1' },
  LATENT_PROFILE: pair,
  PCA: { ...pair, matrix: 'covariance', components: 1 },
  CLUSTERING: { ...pair, scale: 'raw', clusters: 3, compareTo: 5 },
  DISCRIMINANT: { ...pair, group: 'g', method: 'qda', folds: 4 },
  CCA: { x: ['x', 'y'], y: ['w', 'm'] },
  MODERATED_MEDIATION: { x: 'x', m: 'm', y: 'y', w: 'w', stage: 'first' },
  STRUCTURAL_EQUATION_MODEL: { equations: [{ outcome: 'y', predictors: ['x', 'm'] }] },
  ADVANCED_SEM: { models: JSON.stringify([{ factors: { F: ['x', 'y', 'm'] } }]) },
  WELCH_ANOVA: grouped,
  ANCOVA: { ...grouped, controls: ['x'] },
  MANOVA: { ...pair, group: 'g' },
  SCREENING: { variables: ['x', 'y', 'm'], minRun: 3, maxSD: 0.1 },
  MISSING_DATA: { ...pair, mcar: false },
  OUTLIERS: pair,
  CORRELATION_TABLE: { ...pair, method: 'spearman', missing: 'pairwise', diagonal: 'blank' },
  DEMOGRAPHICS: { groups: ['g', 't'], outcomes: ['x', 'y'], postHoc: true },
  SHAPIRO: pair,
  PARTIAL_CORRELATION: { ...pair, controls: ['w'] },
  CORRELATION_DIFFERENCE: { x: 'x', y: 'y', group: 'g' },
  BINOMIAL: { variable: 'g', event: '1', proportion: 0.4 },
  SIGN_TEST: pair,
  KENDALL: pair,
  SIGNAL_DETECTION: { stimulus: 'g', signal: '1', response: 't', yes: '1', groups: ['id'] },
  TWO_PROPORTIONS: { variable: 'g', group: 't', event: '1' },
  ONE_SAMPLE_Z: { ...tFields, variable: 'x', sigma: 2 },
  INDEPENDENT_Z: { ...tFields, ...grouped, sigma1: 2, sigma2: 3 },
  VARIANCE_TEST: { ...tFields, variable: 'x', expect: 4 },
  VARIANCE_RATIO: { ...tFields, ...grouped, expect: 1 },
  MEDIAN_TEST: { ...grouped, ties: 'below' },
  TWO_SAMPLE_KS: { ...grouped, alternative: 'two.sided' },
  COCHRAN_Q: { variables: ['x', 'y', 'w'], event: '1' },
  POINT_BISERIAL: { ...grouped, alpha: 0.05 },
  PHI: { row: 'g', column: 't' },
  KENDALL_W: pair,
  MCNEMAR: pair,
  KAPPA: pair,
  ICC: pair,
  ITEM_ANALYSIS: { ...pair, lower: 1, upper: 5 },
  LOGISTIC: { y: 'g', x: ['x'] },
  ROC: { y: 'g', score: 'x' },
  DESCRIPTION: pair,
  FREQUENCY: { variable: 'g' },
  CROSS_TAB: { row: 'g', column: 't' },
  SPEARMAN: pair,
  MANN_WHITNEY: grouped,
  WILCOXON: pair,
  KRUSKAL_WALLIS: grouped,
  FRIEDMAN: { variables: ['x', 'y', 'm'] },
  TWO_WAY_ANOVA: { value: 'y', factorA: 'g', factorB: 't' },
  FACTORIAL_ANOVA: { value: 'y', between: ['g', 't'] },
  FACTORIAL_REPEATED_ANOVA: {
    variables: ['x', 'y', 'm', 'w'],
    within: [
      { name: 'A', levels: ['1', '2'] },
      { name: 'B', levels: ['1', '2'] },
    ],
  },
  MIXED_ANOVA: { ...pair, group: 'g' },
  BLOCK_REGRESSION: { blocks: [['x'], ['m', 'w']], y: 'y' },
  MODERATION: { x: 'x', w: 'w', y: 'y', kind: 'continuous' },
  MULTIPLE_MEDIATION: { x: 'x', y: 'y', mediators: ['m', 'w'], model: 'parallel' },
  EFA: { variables: ['x', 'y', 'm'] },
  CFA: { factors: [{ name: 'F', items: ['x', 'y', 'm'] }] },
  ONE_SAMPLE_T_TEST: { ...tFields, variable: 'x' },
  TWO_SAMPLE_T_TEST: byGroup,
  PEER_SAMPLE_T_TEST: { ...tFields, variable1: 'x', variable2: 'y' },
  WELCH_T_TEST: byGroup,
  ONE_WAY_ANOVA: grouped,
  PEER_ANOVA: { value: ['x', 'y', 'm'] },
  KOLMOGOROV_SMIRNOV_TEST: pair,
  KURTOSIS_SKEWNESS: pair,
  LEVENE_TEST: { ...pair, center: 'median' },
  PEARSON_CORRELATION_TEST: { ...pair, alpha: 0.05 },
  ONE_LINEAR_REGRESSION: { independent_var: 'x', dependent_var: 'y' },
  MULTI_LINEAR_REGRESSION: { y: 'y', x: ['m', 'x'], method: 'standard' },
  CORR_RELIABILITY: pair,
  HALF_RELIABILITY: { variablesA: ['x'], variablesB: ['y'] },
  HOMO_RELIABILITY: pair,
  SIMPLE_MEDIATOR_TEST: { x: 'x', m: 'm', y: 'y', B: 1000, seed: 37 },
}
const cols: Variable[] = ['x', 'y', 'id', 't', 'g', 'm', 'w'].map((name) => ({
  name,
  type: '等距或等比数据',
}))
const rows = [
  { x: 1, y: 2, id: 'PRIVATE_R01' },
  { x: 2, y: 3, id: 'PRIVATE_R02' },
  { x: 3, y: 1, id: 'PRIVATE_R03' },
  { x: 4, y: 7, id: 'PRIVATE_R04' },
]
const state = useData.getState
const report = {
  method: labels.DESCRIPTION,
  values: { type: 'peer', variables: ['x'], statistic: ['mean', 'count'] },
  report: '保密报告',
  attachment: new Blob(['POSTERIOR']),
}
describe('助手和表单使用相同的分析参数', () => {
  for (const tool of analysisTools) {
    it(tool.name + ' 的工具和表单解析出相同的参数及列名', () => {
      const method = methodId(tool.method)
      const request = tool.name.endsWith('independent_vars')
        ? method === 'LEVENE_TEST'
          ? { ...split, center: 'mean' }
          : split
        : examples[method]
      const resolved = tool.resolve(request, cols)
      expect(parameters(tool.method, resolved.values).tool.name).toBe(tool.name)
      expect(validateForm(tool.method, resolved.values, cols)).toEqual(resolved)
    })
  }
  it('按解析参数时的本地日期填入种子，复用参数时保留原值', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      for (const method of [
        'SIMPLE_MEDIATOR_TEST',
        'MULTIPLE_MEDIATION',
        'MODERATED_MEDIATION',
        'EFA',
        'STRUCTURAL_EQUATION_MODEL',
        'LATENT_PROFILE',
        'CLUSTERING',
        'DISCRIMINANT',
      ] as const) {
        const form = { ...examples[method], seed: undefined }
        vi.setSystemTime(new Date(2026, 11, 31, 23, 59))
        const saved = validateForm(labels[method], form, cols)
        expect(saved.values).toMatchObject({ seed: 20261231 })
        vi.setSystemTime(new Date(2027, 0, 1, 0, 1))
        expect(validateForm(labels[method], form, cols).values).toMatchObject({ seed: 20270101 })
        expect(validateForm(labels[method], saved.values, cols)).toEqual(saved)
        expect(validateForm(labels[method], { ...form, seed: 0 }, cols).values).toMatchObject({
          seed: 0,
        })
      }
    } finally {
      vi.useRealTimers()
    }
  })
  it('层次聚类保留距离与联结，不引入随机参数', () => {
    const values = {
      ...pair,
      method: 'hierarchical',
      metric: 'manhattan',
      linkage: 'single',
      clusters: 3,
      scale: 'z',
    }
    expect(validateForm(labels.CLUSTERING, values, cols)).toEqual({
      values,
      columns: pair.variables,
    })
    expect(() => validateForm(labels.CLUSTERING, { ...values, linkage: 'ward' }, cols)).toThrow(
      'Ward',
    )
    expect(() => validateForm(labels.CLUSTERING, { ...values, seed: 0 }, cols)).toThrow('K-means')
    expect(() => validateForm(labels.CLUSTERING, { ...pair, linkage: 'complete' }, cols)).toThrow(
      '层次聚类',
    )
    expect(() =>
      validateForm(labels.CLUSTERING, { ...pair, clusters: 5, compareTo: 3 }, cols),
    ).toThrow('比较上限')
  })
  it('多元分析检查变量重叠和保留维数', () => {
    expect(() => validateForm(labels.CCA, { x: ['x', 'y'], y: ['y'] }, cols)).toThrow('不重复')
    expect(() => validateForm(labels.DISCRIMINANT, { ...pair, group: 'x' }, cols)).toThrow('不重复')
    expect(() => validateForm(labels.PCA, { ...pair, components: 3 }, cols)).toThrow('成分数')
  })
  it('助手对插值列及其子变量执行判别分析前检查数据泄漏', async () => {
    const method = labels.DISCRIMINANT
    const settings: Variable[] = [
      ...cols.map((col): Variable =>
        col.name === 'x' ? { ...col, missingMethod: '均值插值', subVars: { standard: true } } : col,
      ),
      { name: 'x_标准化', derived: true, type: '等距或等比数据' },
    ]
    const signal = new AbortController().signal
    for (const variable of ['x', 'x_标准化']) {
      const { tool, raw } = parameters(method, { variables: [variable], group: 'g' })
      await expect(tool.execute(raw, { cols: settings, rows, signal })).rejects.toThrow(
        '全样本插值',
      )
    }
  })
  it('独立样本分组描述不丢失组别', () => {
    const form = { type: 'independent', variable: 'x', group: 'g', statistic: ['count'] }
    expect(validateForm(labels.DESCRIPTION, form, cols)).toEqual({
      values: form,
      columns: ['x', 'g'],
    })
  })
})

describe('数据快照与分析结果', () => {
  beforeEach(async () => {
    storage.clear()
    useData.setState(empty)
    await state().setData(rows)
  })
  it('按操作当天填入随机表达式的种子，跨日回放使用保存值', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date(2027, 0, 1))
      await state().addNewVar('抽样', 'Math.random()')
      await state().setFilterExpression('Math.random() < 0.8')
      const recipe = state().study?.recipe
      if (!recipe) throw new Error('未保存数据处理步骤')
      expect(recipe.seed).toBe(20270101)
      expect(recipe.steps.at(-1)).toMatchObject({ kind: 'compute', seed: 20270101 })
      vi.setSystemTime(new Date(2027, 0, 2))
      const result = replaySteps(rows, recipe)
      expect(result.data).toEqual(state().data)
      await state().setFilterExpression('Math.random() < 0.8')
      expect(state().study?.recipe.seed).toBe(20270102)
    } finally {
      vi.useRealTimers()
    }
  })
  it('变量核对和缺失规则一起保存，后续修改和刷新保留标签，清除时删除全部快照字段', async () => {
    const fields = [{ name: 'x', label: '测验分数', lower: 0, upper: 10 }]
    const before = state()
    await expect(state().updateData(before.dataCols, [{ ...fields[0], upper: 0 }])).rejects.toThrow(
      '量程',
    )
    expect(state()).toBe(before)
    await state().updateData(before.dataCols, fields)
    await state().updateData(
      state().dataCols.map((c) => (c.name === 'x' ? { ...c, missingValues: [2] } : c)),
    )
    vi.resetModules()
    const { useData: restored } = await import('../src/hooks/useData')
    expect(restored.getState().study?.fields).toEqual(fields)
    expect(restored.getState().dataRows[1].x).toBeUndefined()
    expect(restored.getState().data?.[1].x).toBe(2)
    await restored.getState().setData(null)
    expect(storage.size).toBe(0)
  })
  it('只改筛选时复用完整处理行和摘要，重新打开后保留种子，初始快照不持有数据', async () => {
    await state().updateData(
      state().dataCols.map((c) =>
        c.name === 'x' ? { ...c, missingValues: [2], subVars: { center: true } } : c,
      ),
    )
    const { unfiltered, dataCols } = state()
    expect(unfiltered?.[1].x).toBeUndefined()
    expect(storage.get('data_rows')).toEqual(unfiltered)
    const saved = storage.get('data_rows')
    await state().setFilterExpression(':::x_中心化::: > 0')
    expect(state().dataRows.map((row) => row.x)).toEqual([3, 4])
    await state().setFilterExpression('Math.random() < 0.6', 77)
    expect(state().unfiltered).toBe(unfiltered)
    expect(state().dataCols).toBe(dataCols)
    expect(storage.get('data_rows')).toBe(saved)
    expect(storage.get('snapshot_version')).toBe(2)
    vi.resetModules()
    const { useData: restored } = await import('../src/hooks/useData')
    expect(restored.getInitialState().data).toBeNull()
    expect(restored.getInitialState().unfiltered).toBeUndefined()
    expect(restored.getState().dataRows).toEqual(state().dataRows)
    expect(restored.getState().study?.recipe.seed).toBe(77)
    await restored.getState().setFilterExpression('')
    expect(restored.getState().dataRows).toEqual(unfiltered)
    await restored.getState().setData(null)
    expect(restored.getState().unfiltered).toBeUndefined()
    expect(restored.getState().dataRows).toEqual([])
  })
  it('旧版保存的筛选子集在首次改动前保持不变，改筛选时回到完整表', async () => {
    storage.set('snapshot_version', 1)
    storage.set('data_rows', rows.slice(2))
    storage.set('filter_expression', ':::x::: > 2')
    const saved = state().study
    if (!saved) throw new Error('未加载测试数据')
    storage.set('study', { ...saved, recipe: { ...saved.recipe, filter: ':::x::: > 2' } })
    vi.resetModules()
    const { useData: restored } = await import('../src/hooks/useData')
    expect(restored.getState().dataRows).toEqual(rows.slice(2))
    await restored.getState().setFilterExpression(':::x::: <= 2')
    expect(restored.getState().dataRows).toEqual(rows.slice(0, 2))
    expect(storage.get('snapshot_version')).toBe(2)
    expect(storage.get('data_rows')).toBeNull()
    await restored.getState().setData(null)
  })
  it('语法错误或其他标签页换表时旧筛选不会覆盖当前快照', async () => {
    const initialState = state()
    await expect(state().setFilterExpression(':::x::: ===')).rejects.toThrow()
    expect(state()).toBe(initialState)
    storage.set('study', { ...state().study, id: 'other' })
    await expect(state().setFilterExpression(':::x::: > 2')).rejects.toThrow('其他页面')
    expect(state()).toBe(initialState)
    expect(storage.get('study')).toMatchObject({ id: 'other' })
  })
  it('旧页面不能用变量设置、清除或导入覆盖另一页面的新表', async () => {
    const stale = state()
    await state().setData([{ y: 88 }, { y: 90 }, { y: 92 }])
    const fresh = state()
    useData.setState(stale)
    await expect(state().updateData(stale.dataCols)).rejects.toThrow('其他页面')
    await expect(state().setData(null)).rejects.toThrow('其他页面')
    await expect(state().setData([{ z: 0 }])).rejects.toThrow('其他页面')
    expect(state().data).toBe(stale.data)
    expect(await restore()).toMatchObject({ data: fresh.data, study: fresh.study })
  })
  it('同一数据的旧修订不能覆盖新筛选，刷新后可以继续编辑', async () => {
    const stale = state()
    await state().setFilterExpression(':::x::: > 2')
    useData.setState(stale)
    await expect(state().addNewVar('分数', ':::x::: * 2')).rejects.toThrow('其他页面')
    const fresh = await restore()
    expect(fresh.dataRows).toHaveLength(2)
    useData.setState(fresh)
    await state().addNewVar('分数', ':::x::: * 2')
    expect((await restore()).dataRows.map((r) => r.分数)).toEqual([6, 8])
  })
  it('已清除的表不会被旧页面写回，打开空白页后也不能覆盖新导入的数据', async () => {
    const stale = state()
    await state().setData(null)
    const blank = state()
    useData.setState(stale)
    await expect(state().updateData(stale.dataCols)).rejects.toThrow('其他页面')
    expect(storage.size).toBe(0)
    useData.setState(blank)
    await state().setData(rows)
    useData.setState(blank)
    await expect(state().setData([{ y: 1 }])).rejects.toThrow('其他页面')
    expect((await restore()).data).toEqual(rows)
  })
  it('结果保留分析时的样本量，不包含原始行或附件，筛选后与当前数据区分', async () => {
    const { study, dataRows } = state()
    if (!study) throw new Error('未加载测试数据')
    const entry = entryOf(report, ['x'], study, dataRows)
    expect(entry).toMatchObject({ inputRows: 4, columns: ['x'] })
    expect(entry).not.toHaveProperty('recipe')
    expect(entry).not.toHaveProperty('attachment')
    expect(JSON.stringify(entry)).not.toContain('PRIVATE')
    expect(isCurrent(entry, state().study)).toBe(true)
    await state().setFilterExpression(':::x::: > 2')
    expect(isCurrent(entry, state().study)).toBe(false)
    expect(entry.inputRows).toBe(4)
    expect(state().dataRows).toHaveLength(2)
    expect(state().report).toEqual([])
  })
  it('协方差模型的变量和样本量来自矩阵，不受工作表筛选影响', async () => {
    const variables = ['item1', 'item2', 'item3']
    const covariance = [
      [1, 0.5, 0.4],
      [0.5, 1, 0.5],
      [0.4, 0.5, 1],
    ]
    const values = {
      models: JSON.stringify([{ estimator: 'ML', factors: { F: variables } }]),
      moments: JSON.stringify({ n: 200, variables, covariance }),
    }
    const { study, dataRows } = state()
    if (!study) throw new Error('未加载测试数据')
    const entry = entryOf({ ...report, method: labels.ADVANCED_SEM, values }, [], study, dataRows)
    await state().setFilterExpression(':::x::: > 9')
    expect(state().dataRows).toHaveLength(0)
    expect(entry.inputRows).toBe(200)
    expect(recordColumns(entry)).toEqual(variables)
    expect(isCurrent(entry, state().study)).toBe(true)
  })
  it('重放缺失值、插值、子变量、计算列及固定种子筛选', async () => {
    await state().updateData(
      state().dataCols.map((c) =>
        c.name === 'x'
          ? { ...c, missingValues: ['2'], missingMethod: '均值插值', subVars: { center: true } }
          : c,
      ),
    )
    await state().addNewVar('抽样', 'Math.random() + :::x_中心化:::', 17)
    await state().setFilterExpression('Math.random() < 0.8', 44)
    const recipe = state().study?.recipe
    if (!recipe) throw new Error('未加载测试数据')
    const { data, columns } = replaySteps(rows, recipe)
    const restored = calculate(columns, data, recipe.filter, recipe.seed)
    expect(data).toEqual(state().data)
    expect(restored.dataRows).toEqual(state().dataRows)
    expect(restored.dataCols).toEqual(state().dataCols)
    expect(state().data?.[1].x).toBe(2)
  })
})
