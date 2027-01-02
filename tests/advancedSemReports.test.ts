import { fitLatentInteraction, fitMimic } from 'psychpen/sem'
import { afterEach, expect, it, vi } from 'vite-plus/test'

import { advancedSemReport } from '../src/lib/calculates/advancedSemReport'
import { coefficient, interval } from '../src/lib/calculates/analysisResult'
import { setLanguage } from '../src/lib/locale'
import { sheetText } from '../src/lib/publication/book'
import { reportTables } from '../src/lib/reportMarkdown'
import { dataset } from './fixtures/datasets'
import { extendedSemCases, extendedSemRows } from './fixtures/methods'

vi.mock('../src/lib/calculates/runLatent', () => import('./fixtures/latent'))
afterEach(() => setLanguage('zh'))

const rows = extendedSemRows()
const report = (model: object) =>
  advancedSemReport(rows, { models: JSON.stringify([model]) }, new AbortController().signal)

it('约束公式和估计值与拟合后的派生量分开，约束模型不报告修正指数', async () => {
  const { report: text } = await report(extendedSemCases.nonlinear)
  const tables = reportTables(text)
  const constrained = tables.find((v) => v.header[0] === '约束')
  const total = tables.flatMap((t) => t.rows).find((r) => r[0] === 'total = a*b+c')
  expect(constrained?.rows[0][0]).toBe('c = a*b')
  expect(constrained?.rows[0][1]).toContain('.250')
  expect(total?.[1]).toContain('.500')
  expect(total?.[5]).toMatch(/^\[/)
  expect(text).not.toMatch(/\| MI \||#### 相等约束|NaN|undefined/)
})

it('二阶潜均值差明确比较方向、标准化参照、释放的截距与两个层级', async () => {
  const { report: text } = await report({
    ...extendedSemCases.secondOrderInvariance,
    referenceGroup: 'South',
    release: [{ item: 'C', group: 'North', parameter: 'intercept' }],
  })
  const tables = reportTables(text)
  expect(text).toContain('部分强等价')
  expect(text).toContain('以 South 的潜变量标准差为单位')
  expect(tables[0].rows.map((r) => r[0])).toContain('一阶因子截距')
  expect(tables[1].rows).toEqual([['North', 'C', '截距']])
  const means = tables[tables.length - 1].rows
  expect(means.map((r) => r[0])).toEqual(['North − South', 'North − South'])
  expect(means[0][4]).toContain('-0.500')
  expect(means[1][4]).toContain('-0.500')
})

it('纵向报告不提前显示潜均值推断，纳入人数按被试计数', async () => {
  setLanguage('en')
  const { report: text } = await report({
    ...extendedSemCases.longitudinal,
    invariance: 'metric',
    release: [{ item: 'x6', parameter: 'loading' }],
  })
  expect(text).toContain('Complete cases: 512')
  expect(text).toContain('residual covariances for the same item across waves')
  expect(text).not.toContain('Latent mean differences')
  expect(reportTables(text)[1].rows).toEqual([['x6', 'Loading']])
})

it('MIMIC 未指定 DIF 时仅报告因子回归和锚题，指定后检验直接效应', async () => {
  setLanguage('en')
  const spec = extendedSemCases.mimic
  const { kind, ...options } = spec
  const model = fitMimic(rows, options)
  const { report: base } = await report({ ...spec, dif: [] })
  expect(base).not.toMatch(/Holm|Δχ²/)
  expect(base).toContain('x1, x2, x3')
  const { report: full } = await report({ kind, ...options })
  const tables = reportTables(full.replaceAll(/<\/?i>/g, ''))
  expect(tables[0].header.at(-1)).toBe('Holm p')
  expect(tables[0].rows[0].slice(0, 2)).toEqual(['z', 'x3'])
  expect(tables[1].rows[0][1]).toEqual('1')
  for (const [table, path] of [
    [tables[0], model.dif[0]],
    [tables[2], model.effects[0]],
  ] as const) {
    expect(table.header.slice(7, 10)).toEqual(['Standardized β', 'SE (β)', '95% CI (β)'])
    expect(table.rows[0].slice(7, 10)).toEqual([
      coefficient(path.standardized),
      coefficient(path.standardizedSE),
      interval(...path.standardizedCI),
    ])
  }
  expect(tables.find((t) => t.header.includes('Anchor items'))?.rows[0][2]).toBe('x1, x2')
})

it('交互报告按指定顺序呈现简单斜率与条件间接效应，列出调节中介指数', async () => {
  const { kind, ...options } = extendedSemCases.interaction
  const values = [1, -1]
  const { report: text, tables: structured } = await report({ kind, ...options, values })
  const { probes, index } = fitLatentInteraction(rows, { ...options, values })
  const tables = reportTables(text)
  expect(structured).toHaveLength(tables.length)
  const slopes = sheetText(structured[1], true).split('\n')
  expect(tables[0].rows[0][0]).toBe('A × B → m')
  for (const [i, { value, slope, indirect }] of probes.entries()) {
    expect(slopes[i + 1].split('\t')).toEqual(
      [value, slope.estimate, slope.se, slope.z, slope.p, slope.lower, slope.upper].map(String),
    )
    expect(tables[1].rows[i].slice(0, 2)).toEqual([coefficient(value), coefficient(slope.estimate)])
    expect(tables[2].rows[i][1]).toEqual(coefficient(indirect?.estimate ?? NaN))
    expect(tables[2].rows[i][5]).toEqual(interval(indirect?.lower ?? NaN, indirect?.upper ?? NaN))
  }
  expect(tables[3].rows[0][1]).toEqual(coefficient(index?.estimate ?? NaN))
  expect(tables.at(-1)?.rows[0]).toEqual(['x1', 'x4', 'x1 × x4'])
})

it('有序题报告注明潜在反应、释放的阈值与校正差异检验，二分类题仅作联合检验', async () => {
  const { data } = await dataset('small.msq')
  const before = ['anxious', 'jittery', 'nervous']
  const after = ['calm', 'relaxed', 'at.ease']
  const model = {
    kind: 'longitudinal',
    estimator: 'WLSMV',
    waves: { Pre: { F: before }, Post: { F: after } },
  }
  const signal = new AbortController().signal
  const { report: ordinal } = await advancedSemReport(
    data,
    {
      models: JSON.stringify([
        {
          ...model,
          release: [{ item: 'at.ease', parameter: 'threshold', threshold: 2 }],
        },
      ]),
    },
    signal,
  )
  expect(reportTables(ordinal)[1].rows).toEqual([['at.ease', '阈值 2']])
  expect(ordinal).toContain('部分强等价')
  const binary = data.map((row) =>
    Object.fromEntries(
      [...before, ...after].map((key) => [
        key,
        typeof row[key] === 'number' ? Number(row[key] > 1) : undefined,
      ]),
    ),
  )
  const { report: joint } = await advancedSemReport(
    binary,
    { models: JSON.stringify([model]) },
    signal,
  )
  expect(reportTables(joint)[0].rows.map((r) => r[0])).toEqual(['形态等价', '强等价', '严格等价'])
  expect(joint).toContain('含二分类题')
  const { report: dif } = await advancedSemReport(
    data,
    {
      models: JSON.stringify([
        {
          kind: 'mimic',
          estimator: 'WLSMV',
          factors: { F: before },
          causes: ['gender'],
          dif: [{ item: 'nervous', cause: 'gender' }],
        },
      ]),
    },
    signal,
  )
  expect(dif).toContain('潜在连续反应')
  for (const text of [ordinal, joint, dif]) {
    expect(text).toContain('Satorra (2000)')
    expect(text).not.toMatch(/NaN|undefined|AIC|BIC/)
  }
})
