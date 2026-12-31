import { strFromU8, unzipSync } from 'fflate'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import {
  advancedSemInput,
  semSettings,
  type AdvancedSemSettings,
} from '../src/lib/calculates/advancedSem'
import { advancedSemReport } from '../src/lib/calculates/advancedSemReport'
import { calculate, prepareRows } from '../src/lib/calculates/pipeline'
import { STATISTICS_SUB_PAGES_LABELS as labels } from '../src/lib/catalog'
import { setLanguage } from '../src/lib/locale'
import { bookItems, bookMarkdown, initialSettings, sections } from '../src/lib/publication/book'
import { sectionData } from '../src/lib/publication/content'
import { createWord } from '../src/lib/publication/word'
import { entryOf } from '../src/lib/records/archive'
import { parameters, validateForm } from '../src/lib/records/parameters'
import { materialize, newStudy } from '../src/lib/records/recipe'
import { readSteps, writeSteps } from '../src/lib/records/transfer'
import { reportTables } from '../src/lib/reportMarkdown'
import { dataset } from './fixtures/datasets'
import {
  binaryHigher,
  binaryHsRows,
  extendedSemCases,
  extendedSemRows,
  measurementCases,
} from './fixtures/methods'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
afterEach(() => setLanguage('zh'))

function prepareSample({ cols, data }: ReturnType<typeof prepareRows>) {
  const { dataRows, dataCols } = calculate(cols, data)
  return { data, rows: dataRows, dataCols }
}
const hs = prepareSample(await dataset(measurementCases.sample))
const extended = prepareSample(prepareRows(extendedSemRows()))
const signal = new AbortController().signal
const { cfa, secondOrder } = measurementCases
const { factors } = cfa
const esem = { kind: 'esem', ...measurementCases.esem }
const methods = { U: ['x1', 'x4', 'x7'], V: ['x2', 'x5', 'x8'], W: ['x3', 'x6', 'x9'] }
const variables = Object.values(factors).flat()
const settings = (spec: object) => ({ models: JSON.stringify([spec]) })
const method = labels.ADVANCED_SEM

function population(kind: 'bifactor' | 'method' | 'mtmm') {
  const a = [11, 9, 12, 10, 12, 9, 11, 13, 10]
  const b = [5, 7, 4, 8, 6, 5, 4, 7, 6]
  const covariance = a.map((x, i) =>
    a.map((y, j) => {
      const traits = Math.floor(i / 3) === Math.floor(j / 3) ? 1 : kind === 'bifactor' ? 0 : 0.25
      const shared = kind === 'bifactor' || i % 3 === j % 3 ? 1 : kind === 'method' ? 0 : 0.125
      return (x * y * traits + b[i] * b[j] * shared) / 256 + (i === j ? 0.5 : 0)
    }),
  )
  return {
    ...settings({
      kind,
      factors,
      methods: kind === 'bifactor' ? undefined : methods,
      estimator: 'ML',
    }),
    moments: JSON.stringify({ variables, covariance, n: 512, divisor: 'n' }),
  }
}

async function replay(
  values: AdvancedSemSettings,
  expected: string[],
  source = hs,
  used: string[] = values.moments ? [] : variables,
) {
  const { data, rows, dataCols } = source
  const study = await newStudy(data, dataCols)
  const { tool, raw } = parameters(method, values)
  const output = await tool.execute(raw, { rows, cols: dataCols, signal })
  const { columns } = tool.resolve(raw, dataCols)
  if (source === hs) expect(columns).toEqual(used)
  else expect(columns.toSorted()).toEqual(used.toSorted())
  if (!values.moments)
    expect(advancedSemInput(rows.slice(0, 1), values).data).toEqual([
      Object.fromEntries(columns.map((v) => [v, rows[0][v]])),
    ])
  const entry = entryOf(output, columns, study, rows, 'assistant')
  expect(entry.inputRows).toBe(values.moments ? 512 : rows.length)
  const [plan] = readSteps(writeSteps([entry]), study.recipe.source)
  expect(plan.values).toEqual(values)
  const restored = materialize(data, plan.recipe)
  const task = parameters(labels[plan.method], plan.values)
  const result = await task.tool.execute(task.raw, {
    rows: restored.dataRows,
    cols: restored.dataCols,
    signal,
  })
  expect(result.report).toBe(entry.report)
  const content = sections(bookItems([entry]), initialSettings, study)
  const markdown = bookMarkdown(content, initialSettings, new Map())
  const docx = createWord({
    ...initialSettings,
    style: initialSettings,
    sections: content.map((s) => sectionData(s)),
  })
  const xml = strFromU8(unzipSync(docx)['word/document.xml'])
  for (const text of [entry.report, markdown, xml]) {
    for (const name of expected) expect(text.replaceAll('\\*', '*')).toContain(name)
    expect(text).not.toMatch(/undefined|NaN/)
  }
  for (const table of reportTables(markdown))
    for (const row of table.rows) expect(row).toHaveLength(table.header.length)
  return result.report
}

it.each(['zh', 'en'] as const)(
  '等价性、DIF、交互和非线性约束使用同一组设置执行、回放及导出（%s）',
  async (language) => {
    setLanguage(language)
    const zh = language === 'zh'
    const { longitudinal, secondOrderInvariance, mimic, interaction, nonlinear } = extendedSemCases
    const paired = [...factors.A, ...factors.B]
    await replay(
      settings(longitudinal),
      [
        zh ? '纵向测量等价性' : 'Longitudinal measurement invariance',
        zh ? '参照波次' : 'Reference wave',
        'Post − Pre',
        'Δχ²',
      ],
      extended,
      paired,
    )
    await replay(
      settings(secondOrderInvariance),
      [
        zh ? '二阶因素测量等价性' : 'Second-order measurement invariance',
        zh ? '参照组' : 'Reference group',
        'South − North',
        'Δχ²',
      ],
      extended,
      [...variables, 'school'],
    )
    await replay(
      settings(binaryHigher),
      [
        'Theta',
        zh ? '阈值、一阶载荷与题目截距' : 'Thresholds, first-order loadings and item intercepts',
        'Δχ²',
      ],
      prepareSample(prepareRows(binaryHsRows(hs.data))),
      [...variables, 'sex'],
    )
    await replay(settings(mimic), ['MIMIC', 'Holm p', zh ? '锚题' : 'Anchor items'], extended, [
      ...factors.A,
      'z',
    ])
    await replay(
      settings(interaction),
      [
        zh ? '简单斜率' : 'Simple slopes',
        zh ? '条件间接效应' : 'Conditional indirect effects',
        'A → m → y',
      ],
      extended,
      [...paired, 'm', 'y'],
    )
    await replay(
      settings(nonlinear),
      [
        zh ? '拟合时的参数约束' : 'Constraints imposed during fitting',
        zh ? '派生参数' : 'Defined parameters',
        'c = a*b',
      ],
      extended,
      ['x', 'm', 'y'],
    )
  },
)

it.each(['zh', 'en'] as const)(
  '单因子示例和 CFA 分别用 terms 和 residuals 指定残差协方差（%s）',
  async (language) => {
    setLanguage(language)
    const base = { estimator: 'ML', factors }
    const custom = settings({ ...base, terms: [{ lhs: 'x1', op: '~~', rhs: 'x2' }] })
    const measurement = settings({ ...base, kind: 'cfa', residuals: [['x1', 'x2']] })
    expect(semSettings(custom).analysis).toBe('custom')
    expect(semSettings(measurement).analysis).toBe('measurement')
    const fits = await Promise.all(
      [custom, measurement].map(async (options) => {
        const report = await advancedSemReport(hs.rows, options, signal)
        const table = reportTables(report).find(({ header }) => header.includes('χ²'))
        if (!table) throw new Error('缺少拟合结果')
        return table.rows[0][table.header.indexOf('χ²')]
      }),
    )
    expect(fits[0]).toMatch(/\d/)
    expect(fits[0]).toBe(fits[1])
  },
)

it('纵向、二阶等价、MIMIC 和交互需要原始记录，校验分组列、锚题和模型输入', () => {
  const { longitudinal, secondOrderInvariance, mimic, interaction } = extendedSemCases
  const { dataCols } = extended
  const validate = (options: AdvancedSemSettings) => validateForm(method, options, dataCols)
  const { moments } = population('bifactor')
  for (const model of [longitudinal, secondOrderInvariance, mimic, interaction]) {
    expect(() => validate({ ...settings(model), moments })).toThrow('原始记录')
    expect(() => validate({ models: JSON.stringify([model, cfa]) })).toThrow()
  }
  for (const model of [
    { ...longitudinal, reference: 'unknown' },
    { ...secondOrderInvariance, group: 'unknown' },
    { ...secondOrderInvariance, estimator: 'DWLS' },
    { ...mimic, dif: factors.A.map((item) => ({ item, cause: 'z' })) },
    { ...interaction, stage: 'second' },
    { ...interaction, estimator: 'WLSMV' },
  ])
    expect(() => validate(settings(model))).toThrow()
})

it.each(['zh', 'en'] as const)('测量模型使用同一组设置执行、回放及导出（%s）', async (language) => {
  setLanguage(language)
  const zh = language === 'zh'
  await replay(settings(cfa), [
    'CR 95% CI',
    'AVE 95% CI',
    'HTMT',
    '100 / 100',
    '.842',
    '.813',
    '.865',
    zh ? '得分确定性 FD' : 'Score determinacy FD',
  ])
  await replay(settings(secondOrder), ['Higher → A', 'HTMT', zh ? '二阶 CFA' : 'Second-order CFA'])
  await replay(population('bifactor'), [
    'ωH',
    'ωHS',
    'I-ECV',
    'PUC',
    'G → x1',
    zh ? '构念可复制性 H' : 'Construct replicability H',
  ])
  for (const kind of ['method', 'mtmm'] as const) {
    const text = await replay(population(kind), [
      'U → x1',
      'A → x1',
      zh ? '方法效应' : 'Method effects',
    ])
    expect(text).not.toMatch(/HTMT|AVE|ωH|I-ECV|PUC|replicability|可复制性/)
  }
  const ordinary = await replay(settings(esem), [
    'Varimax',
    'F1 → x9',
    '22.897',
    zh ? '联合估计' : 'estimated jointly',
  ])
  const bifactor = await replay(settings({ ...esem, rotation: 'biquartimin' }), [
    'Bifactor-ESEM',
    'Bi-quartimin',
    'G → x9',
    '22.897',
  ])
  for (const text of [ordinary, bifactor]) expect(text).not.toMatch(/\| MI \||ωHS|HTMT/)
})

it('有序指标的组合信度明确潜在反应口径，不输出原始分数信度', async () => {
  const mood = await dataset('small.msq')
  const text = await advancedSemReport(
    mood.data,
    settings({
      kind: 'cfa',
      estimator: 'WLSMV',
      factors: { A: ['anxious', 'jittery', 'nervous'], B: ['calm', 'relaxed', 'at.ease'] },
    }),
    signal,
  )
  expect(text).toContain('潜在连续反应等权求和')
  expect(text).toContain('纳入 197 条完整记录')
  expect(text).toContain('.716')
  expect(text).not.toMatch(/原始 CR|NaN|undefined/)
})

it('解不恰当时不报告信效度', async () => {
  const { rows } = hs
  const text = await advancedSemReport(
    rows,
    settings({ kind: 'bifactor', estimator: 'ML', factors }),
    signal,
  )
  expect(text).toContain('不恰当')
  expect(text).not.toMatch(/ωH|\| CR \||PUC|I-ECV/)
})

it('只传递模型用到的列并校验跨模型和估计方法限制', () => {
  const { rows, dataCols } = hs
  const sample = population('bifactor')
  expect(advancedSemInput(rows.slice(0, 1), settings(esem)).data).toEqual([
    Object.fromEntries(variables.map((v) => [v, rows[0][v]])),
  ])
  expect(semSettings(sample).numeric).toEqual([])
  for (const values of [
    { models: JSON.stringify([cfa, esem]) },
    { models: JSON.stringify([{ factors }, cfa]) },
    { ...settings(cfa), moments: sample.moments },
    settings({ ...cfa, bootstrap: 1 }),
    settings({ ...cfa, kind: 'mtmm' }),
    settings({ ...cfa, kind: 'bad' }),
    settings({ ...cfa, seed: -1 }),
    settings({ ...esem, outcome: 'x1' }),
    settings({ ...esem, estimator: 'WLSMV' }),
    settings({ ...esem, rotation: 'biquartimin', factors: 2 }),
    settings({ ...esem, outcome: 'unknown' }),
  ])
    expect(() => validateForm(method, values, dataCols)).toThrow()
})
