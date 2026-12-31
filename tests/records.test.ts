import { beforeEach, describe, expect, it, vi } from 'vite-plus/test'

import { remember, rerun } from '../src/hooks/records'
import { useData } from '../src/hooks/useData'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/hooks/useNav'
import { bookItems, checks, initialSettings, sections } from '../src/lib/publication/book'
import {
  entryOf,
  filterEntries,
  isCurrent,
  maxBytes,
  maxRecords,
  methodId,
  prepend,
  recordColumns,
  type MethodId,
} from '../src/lib/records/archive'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { materialize, newStudy } from '../src/lib/records/recipe'
import { readSteps, writeSteps } from '../src/lib/records/transfer'
import { analysisTools } from '../src/tools/funcs/statistics'
import type { Variable } from '../src/types'

const storage = vi.hoisted(() => new Map<string, unknown>())
vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
vi.mock('idb-keyval', () => ({
  getMany: (keys: string[]) => Promise.resolve(structuredClone(keys.map((k) => storage.get(k)))),
  set: (k: string, v: unknown) => Promise.resolve(storage.set(k, structuredClone(v))),
  update: (key: string, change: (old: unknown) => unknown) => {
    return Promise.resolve(storage.set(key, structuredClone(change(storage.get(key)))))
  },
  setMany: (pairs: [string, unknown][]) =>
    Promise.resolve(pairs.forEach(([k, v]) => storage.set(k, structuredClone(v)))),
  delMany: (keys: string[]) => Promise.resolve(keys.forEach((k) => storage.delete(k))),
}))

it('搜索按方法和列名组合匹配，不改变时间顺序，兼容全角与大小写', () => {
  const list: { method: MethodId; columns: string[] }[] = [
    { method: 'CROSS_TAB', columns: ['Q1', '班级'] },
    { method: 'CROSS_TAB', columns: ['Q2', '班级'] },
    { method: 'CFA', columns: ['q1', 'Q2'] },
  ]
  expect(filterEntries(list, '  ')).toBe(list)
  expect(filterEntries(list, '交叉 Ｑ１')).toEqual([list[0]])
  expect(filterEntries(list, 'q2')).toEqual(list.slice(1))
  expect(filterEntries(list, 'Q1 班级')).toEqual([list[0]])
  expect(filterEntries(list, 'crosstabs Ｑ２')).toEqual([list[1]])
  expect(filterEntries(list, 'confirmatory Q1')).toEqual([list[2]])
  expect(filterEntries(list, '反向题')).toEqual([])
})

const pair = { variables: ['x', 'y'] }
const grouped = { value: 'y', group: 'g' }
const tFields = { expect: 0, alpha: 0.05, alternative: 'two.sided' }
const split = { dataVar: 'x', groupVar: 'g' }
const byGroup = { ...split, ...tFields }
const examples: Record<MethodId, object> = {
  MULTILEVEL_MODEL: { y: 'y', cluster: 'id', within: ['x'] },
  LINEAR_MIXED_MODEL: { y: 'y', subject: 'id', time: 't', group: 'g', reference: '1' },
  LATENT_PROFILE: pair,
  MODERATED_MEDIATION: { x: 'x', m: 'm', y: 'y', w: 'w', stage: 'first' },
  STRUCTURAL_EQUATION_MODEL: { equations: [{ outcome: 'y', predictors: ['x', 'm'] }] },
  ADVANCED_SEM: { models: JSON.stringify([{ factors: { F: ['x', 'y', 'm'] } }]) },
  WELCH_ANOVA: grouped,
  ANCOVA: { ...grouped, controls: ['x'] },
  MANOVA: { ...pair, group: 'g' },
  SHAPIRO: pair,
  PARTIAL_CORRELATION: { ...pair, controls: ['w'] },
  CORRELATION_DIFFERENCE: { x: 'x', y: 'y', group: 'g' },
  BINOMIAL: { variable: 'g', event: '1', proportion: 0.4 },
  SIGN_TEST: pair,
  KENDALL: pair,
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
const signal = () => new AbortController().signal
const report = {
  method: labels.DESCRIPTION,
  values: { type: 'peer', variables: ['x'], statistic: ['mean', 'count'] },
  report: '保密报告',
  attachment: new Blob(['POSTERIOR']),
}
describe('助手和表单使用同一套分析步骤', () => {
  for (const tool of analysisTools) {
    it(tool.name + ' 的工具、表单、JSON 与复算参数往返', async () => {
      const method = methodId(tool.method)
      const request = tool.name.endsWith('independent_vars')
        ? method === 'LEVENE_TEST'
          ? { ...split, center: 'mean' }
          : split
        : examples[method]
      const resolved = tool.resolve(request, cols)
      const { recipe } = await newStudy(rows, cols)
      const [plan] = readSteps(
        writeSteps([{ recipe, method, values: resolved.values }]),
        recipe.source,
      )
      expect(parameters(tool.method, plan.values).tool.name).toBe(tool.name)
      expect(validateForm(tool.method, plan.values, cols)).toEqual(resolved)
    })
  }
  it('独立样本分组描述不丢失组别', () => {
    const form = { type: 'independent', variable: 'x', group: 'g', statistic: ['count'] }
    expect(validateForm(labels.DESCRIPTION, form, cols)).toEqual({
      values: form,
      columns: ['x', 'g'],
    })
  })
})

describe('本机分析记录', () => {
  beforeEach(async () => {
    await state().setData(null)
    await state().setData(rows)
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
  it('保留前后人数、按旧步骤单独运行，不回写当前数据', async () => {
    remember(report, 'manual', signal())
    const first = state().records[0]
    const text = writeSteps([first])
    expect(first).not.toHaveProperty('attachment')
    expect(text).not.toMatch(/PRIVATE|保密报告|POSTERIOR|attachment|apiKey/)
    await state().setFilterExpression(':::x::: > 2')
    expect(isCurrent(first, state().study)).toBe(false)
    const current = await rerun(first, false, signal(), first)
    expect(current).toMatchObject({
      inputRows: 2,
      complete: 2,
      previous: { inputRows: 4, complete: 4 },
    })
    const prior = await rerun(readSteps(text, first.recipe.source)[0], true, signal())
    expect(prior.inputRows).toBe(4)
    expect(isCurrent(prior, state().study)).toBe(false)
    expect(state().dataRows).toHaveLength(2)
    expect(storage.get('records')).toEqual(state().records)
    await state().setData(null)
    expect(storage.size).toBe(0)
    expect(state().records).toHaveLength(0)
  })
  it('协方差模型按矩阵变量检索，复算及报告来源不受工作表设置和 JSON 排版影响', async () => {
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
    const study = state().study
    if (!study) throw new Error('未加载测试数据')
    const first = await rerun(
      { method: 'ADVANCED_SEM', values, recipe: study.recipe },
      false,
      signal(),
    )
    const [plan] = readSteps(writeSteps([first]), study.recipe.source)
    expect(plan.values).toMatchObject({ moments: values.moments })
    await state().updateData(
      state().dataCols.map((c) => (c.name === 'x' ? { ...c, missingValues: [2] } : c)),
    )
    await state().setFilterExpression(':::x::: > 9')
    expect(state().dataRows).toHaveLength(0)
    const original = await rerun(plan, true, signal())
    expect(original).toMatchObject({ report: first.report, values: first.values, inputRows: 200 })
    const moments = JSON.stringify({ variables, covariance, divisor: 'n-1', n: 200 }, null, 2)
    const replay = await rerun(
      { ...plan, values: { ...plan.values, moments } },
      false,
      signal(),
      first,
    )
    expect(replay).toMatchObject({
      columns: [],
      inputRows: 200,
      report: first.report,
      previous: { inputRows: 200 },
    })
    expect(recordColumns(first)).toEqual(variables)
    expect(filterEntries(state().records, 'ＩＴＥＭ１ item3')).toEqual([replay, original, first])
    expect(isCurrent(first, state().study)).toBe(true)
    const items = bookItems([first, replay])
    expect(checks(items, state().study)).toEqual(checks(bookItems([first]), study))
    const notes = sections(items, initialSettings, state().study)
      .flatMap((item) => item.notes)
      .join(' ')
    expect(notes).toContain('样本协方差矩阵，N = 200')
    expect(notes).not.toMatch(/历史结果|筛选后/)
  })
  it('导入时阻止数据被替换、值类型变化、行序变化、未知方法与不兼容结构', async () => {
    remember(report, 'assistant', signal())
    const entry = state().records[0]
    const text = writeSteps([entry])
    const { source } = entry.recipe
    for (const other of [
      rows.toReversed(),
      rows.map((row) => ({ ...row, x: String(row.x) })),
      rows.slice(1),
    ]) {
      const imported = await newStudy(
        other,
        source.names.map((name) => ({ name })),
      )
      expect(() => readSteps(text, imported.recipe.source)).toThrow('不一致')
    }
    expect(() => readSteps(text, { ...source, names: source.names.slice(1) })).toThrow('列名')
    for (const broken of [
      text.replace('"schema": 1', '"schema": 100'),
      text.replace('"DESCRIPTION"', '"constructor"'),
      text.replace('"app":', '"data":[],"app":'),
      text.replace('"filter"', '"other"'),
    ])
      expect(() => readSteps(broken, source)).toThrow()
    await state().setData(rows.toReversed())
    expect(state().records).toEqual([])
    await expect(rerun(entry, true, signal())).rejects.toThrow('不一致')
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
    remember(report, 'manual', signal())
    const entry = state().records[0]
    const [plan] = readSteps(writeSteps([entry]), entry.recipe.source)
    const restored = materialize(rows, plan.recipe)
    const repeated = await rerun(plan, true, signal())
    expect(isCurrent(repeated, state().study)).toBe(true)
    expect(restored.data).toEqual(state().data)
    expect(restored.dataRows).toEqual(state().dataRows)
    expect(restored.dataCols).toEqual(state().dataCols)
    expect(state().data?.[1].x).toBe(2)
  })
  it('取消、失效及失败步骤不改写已有记录', async () => {
    remember(report, 'assistant', signal())
    const first = state().records[0]
    const next = await rerun(first, false, signal())
    await expect(rerun(first, false, AbortSignal.abort())).rejects.toThrow()
    await expect(rerun({ ...first, values: {} }, false, signal())).rejects.toThrow()
    const pending = rerun(first, false, signal())
    await state().setFilterExpression(':::x::: > 0')
    await expect(pending).rejects.toThrow('变更')
    expect(state().records).toEqual([next, first])
    state().removeEntries([first.id])
    expect(storage.get('records')).toEqual([next])
  })
  it('数量与容量一起限制，超大单条无法挤掉全部记录', async () => {
    const study = await newStudy(rows, cols)
    const first = entryOf(report, ['x'], study, rows, 'manual')
    const more = Array.from({ length: maxRecords }, (_, i) => ({ ...first, id: String(i) }))
    const next = prepend(more, first)
    expect(next.length).toBe(maxRecords)
    expect(next.at(-1)?.id).toBe(String(maxRecords - 2))
    expect(() => prepend(next, { ...first, report: 'a'.repeat(maxBytes) })).toThrow('8 MiB')
  })
})
